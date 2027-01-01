const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const uri = process.env.REGISTRATION_TEST_URI;

test('only new website registrations require confirmation; mobile endpoints and legacy logins remain unchanged', {skip:!uri}, async t => {
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:/);
  process.env.JWT_SECRET = 'isolated-registration-only-test-secret';
  const mailer = require('../src/utils/mailer');
  const original = {configured:mailer.isMailerConfigured, send:mailer.sendContactEmail};
  const {OAuth2Client}=require('google-auth-library');
  const originalGoogle=OAuth2Client.prototype.verifyIdToken;
  process.env.GOOGLE_CLIENT_ID='isolated-google-client';
  OAuth2Client.prototype.verifyIdToken=async({idToken})=>({getPayload:()=>({sub:idToken,email:`${idToken}@example.test`,email_verified:true,name:'Google User'})});
  const mails=[];
  mailer.isMailerConfigured = () => true;
  mailer.sendContactEmail = async mail => {mails.push(mail);};
  let server;
  try {
    await mongoose.connect(uri, {dbName:'registration_email_isolated'});
    const User = require('../src/models/User');
    const {EmailCode,Session} = require('../src/models/MobileWorkspace');
    await Promise.all([User.init(),EmailCode.init(),Session.init()]);
    const {protect} = require('../src/middleware/authMiddleware');
    const app=express();app.use(express.json());
    app.use('/api/auth',require('../src/middleware/webSession')(new Set(['http://localhost:5173'])),require('../src/routes/authRoutes'));
    app.use('/api/mobile-security',require('../src/routes/mobileSecurityRoutes'));
    app.get('/api/private',protect,(req,res)=>res.json({ok:true}));
    app.post('/api/private',protect,(req,res)=>res.json({ok:true}));
    app.use(require('../src/middleware/errorMiddleware').errorHandler);
    server=await new Promise(resolve=>{const instance=app.listen(0,'127.0.0.1',()=>resolve(instance));});
    const call=async(path,body,token,client='mobile')=>{
      const response=await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Study-Birds-Client':client,Origin:'http://localhost:5173',...(token?{Authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:response.status,cookie:response.headers.get('set-cookie'),data:await response.json()};
    };
    const password='Sparrow!Secure2026';
    await t.test('legacy accounts with unverified mail log in without any verification email',async()=>{
      const legacy=await User.create({name:'Legacy',email:'legacy@example.test',password,emailVerified:false,role:'student'});
      await User.collection.updateOne({_id:legacy._id},{$unset:{registrationPending:1}});
      for(let count=0;count<2;count++){
        const login=await call('auth/login',{email:legacy.email,password});
        assert.equal(login.status,200);assert.equal(login.data.user.registrationPending,false);
        assert.equal((await call('private',undefined,login.data.token)).status,200);
      }
      assert.equal(mails.length,0);
    });
    const Pending = require('../src/models/PendingWebRegistration');
    const Profile = require('../src/models/StudentProfile');
    await Pending.init();
    const snapshot = async () => Promise.all([User.countDocuments(), Profile.countDocuments(), Session.countDocuments()]);
    for (const client of ['mobile', 'web']) await t.test(`website signup creates no user, profile, session or cookie until valid OTP (${client})`, async () => {
      const payload = {name:'New User',email:`new-${client}@example.test`,password,registrationPending:false,emailVerified:true};
      const before = await snapshot();
      const first = await call('auth/register-web',payload,undefined,client);
      assert.equal(first.status,428,JSON.stringify(first));
      assert.equal(first.data.requiresRegistrationVerification,true);
      for (const key of ['token','refreshToken','user']) assert.equal(first.data[key],undefined);
      assert.equal(first.cookie,null);
      assert.deepEqual(await snapshot(),before);
      const pending = await Pending.findOne({email:payload.email}).lean();
      assert.equal(pending.password,undefined);
      assert.equal(mails.at(-1).client,'web');
      const code = mails.at(-1).emailContent.code;
      const confirm = {...payload,registrationId:first.data.registrationId,registrationCode:code};
      assert.equal((await call('auth/login',{email:payload.email,password},undefined,client)).status,401);
      assert.equal((await call('auth/register-web',payload,undefined,client)).status,429);
      assert.equal((await call('auth/register-web',{...confirm,registrationCode:code==='111111'?'222222':'111111'},undefined,client)).status,400);
      assert.equal((await call('auth/register-web',{...confirm,password:'Different!Secure2026'},undefined,client)).status,400);
      assert.deepEqual(await snapshot(),before);
      const confirmed = await call('auth/register-web',confirm,undefined,client);
      assert.equal(confirmed.status,201,JSON.stringify(confirmed));
      assert.equal(confirmed.data.user.emailVerified,true);
      assert.equal(confirmed.data.user.registrationPending,false);
      assert.equal(await Pending.countDocuments({email:payload.email}),0);
      assert.equal(await User.countDocuments({email:payload.email}),1);
      assert.equal(await Profile.countDocuments({user:confirmed.data.user._id}),1);
      assert.equal((await call('private',undefined,confirmed.data.token,client)).status,200);
      assert.equal((await call('auth/register-web',confirm,undefined,client)).status,400);
      const count = mails.length;
      assert.equal((await call('auth/login',{email:payload.email,password},undefined,client)).status,200);
      assert.equal(mails.length,count);
    });
    await t.test('cancellation, expiry, five wrong attempts and mail failures never create accounts', async () => {
      const before = await snapshot();
      for (const mode of ['cancel','expire','attempts','mail']) {
        const payload = {name:'Unfinished',email:`${mode}@example.test`,password};
        if (mode === 'mail') mailer.sendContactEmail = async () => {throw new Error('mail unavailable');};
        const first = await call('auth/register-web',payload);
        if (mode === 'mail') {
          assert.equal(first.status,500);
          assert.equal(await Pending.countDocuments({email:payload.email}),0);
          mailer.sendContactEmail = async mail => {mails.push(mail);};
          continue;
        }
        const confirm = {...payload,registrationId:first.data.registrationId,registrationCode:mails.at(-1).emailContent.code};
        if (mode === 'cancel') await call('auth/register-web/cancel',{registrationId:first.data.registrationId});
        if (mode === 'expire') await Pending.updateOne({email:payload.email},{$set:{expiresAt:new Date(Date.now()-1)}});
        if (mode === 'attempts') for(let i=0;i<5;i++) {
          assert.equal((await call('auth/register-web',{...confirm,registrationCode:confirm.registrationCode==='111111'?'222222':'111111'})).status,400);
        }
        assert.equal((await call('auth/register-web',confirm)).status,400);
      }
      assert.deepEqual(await snapshot(),before);
    });
    await t.test('simultaneous confirmation creates exactly one account', async () => {
      const payload={name:'Concurrent',email:'concurrent@example.test',password};
      const first=await call('auth/register-web',payload);
      const confirm={...payload,registrationId:first.data.registrationId,registrationCode:mails.at(-1).emailContent.code};
      const results=await Promise.all([call('auth/register-web',confirm),call('auth/register-web',confirm)]);
      assert.equal(results.filter(result=>result.status===201).length,1);
      assert.equal(await User.countDocuments({email:payload.email}),1);
    });
    await t.test('existing optional two-factor authentication still applies independently',async()=>{
      const user=await User.create({name:'Two Factor',email:'two-factor@example.test',password,emailVerified:false,twoFactorEnabled:true});
      const login=await call('auth/login',{email:user.email,password});
      assert.equal(login.status,428);assert.equal(login.data.requiresTwoFactor,true);
      const complete=await call('auth/login',{email:user.email,password,twoFactorCode:mails.at(-1).emailContent.code});
      assert.equal(complete.status,200);assert.equal(complete.data.user.registrationPending,false);
    });
    await t.test('new web Google registration also creates no account before confirmation',async()=>{
      const before=await snapshot();
      const first=await call('auth/google-web',{credential:'google-new'});
      assert.equal(first.status,428);assert.equal(first.data.requiresEmailVerification,true);
      assert.equal(first.data.token,undefined);assert.equal(first.cookie,null);
      assert.deepEqual(await snapshot(),before);
      const code=mails.at(-1).emailContent.code;
      assert.equal((await call('auth/google-web',{credential:'google-new'})).status,429);
      assert.equal(await User.countDocuments({email:'google-new@example.test'}),0);
      assert.equal((await call('auth/google-web',{credential:'google-new',emailCode:code})).status,400);
      const confirmed=await call('auth/google-web',{credential:'google-new',registrationId:first.data.registrationId,emailCode:code});
      assert.equal(confirmed.status,200);assert.equal(confirmed.data.user.emailVerified,true);
      const sends=mails.length;
      assert.equal((await call('auth/google-web',{credential:'google-new'})).status,200);assert.equal(mails.length,sends);
      await User.create({name:'Legacy Google',email:'google-old@example.test',googleId:'google-old',authProvider:'google',emailVerified:false});
      assert.equal((await call('auth/google-web',{credential:'google-old'})).status,200);assert.equal(mails.length,sends);
    });
    await t.test('the mobile registration endpoint retains its previous unrestricted session behavior',async()=>{
      const count=mails.length;
      const signup=await call('auth/register',{name:'Mobile User',email:'mobile-original@example.test',password},undefined,'mobile');
      assert.equal(signup.status,201);assert.equal(signup.data.user.registrationPending,false);
      assert.equal(signup.data.user.emailVerified,false);
      assert.equal((await call('private',undefined,signup.data.token)).status,200);
      assert.equal(mails.length,count);
      const first=await call('auth/google',{credential:'google-mobile-original'});
      assert.equal(first.status,200);
      assert.equal(first.data.user.emailVerified,true);
      const second=await call('auth/google',{credential:'google-mobile-original'});
      assert.equal(second.status,200);assert.equal(second.data.user.registrationPending,false);
    });
    await t.test('mail configuration failure prevents new signup without changing legacy login',async()=>{
      mailer.isMailerConfigured=()=>false;
      assert.equal((await call('auth/register-web',{name:'Unavailable',email:'unavailable@example.test',password})).status,503);
      assert.equal(await User.countDocuments({email:'unavailable@example.test'}),0);
      assert.equal((await call('auth/login',{email:'legacy@example.test',password})).status,200);
    });
  } finally {
    if(server)await new Promise(resolve=>server.close(resolve));
    await mongoose.disconnect();mailer.isMailerConfigured=original.configured;mailer.sendContactEmail=original.send;OAuth2Client.prototype.verifyIdToken=originalGoogle;
  }
});
