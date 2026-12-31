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
    app.use('/api/auth',require('../src/routes/authRoutes'));
    app.use('/api/mobile-security',require('../src/routes/mobileSecurityRoutes'));
    app.get('/api/private',protect,(req,res)=>res.json({ok:true}));
    app.post('/api/private',protect,(req,res)=>res.json({ok:true}));
    app.use(require('../src/middleware/errorMiddleware').errorHandler);
    server=await new Promise(resolve=>{const instance=app.listen(0,'127.0.0.1',()=>resolve(instance));});
    const call=async(path,body,token,client='mobile')=>{
      const response=await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Study-Birds-Client':client,...(token?{Authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:response.status,data:await response.json()};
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
    for(const client of ['mobile','web'])await t.test(`${client} caller cannot bypass the website registration confirmation using its session, login, or refresh`,async()=>{
      const email=`new-${client}@example.test`;
      const signup=await call('auth/register-web',{name:'New User',email,password,registrationPending:false,emailVerified:true},undefined,client);
      assert.equal(signup.status,201,JSON.stringify(signup));
      assert.equal(signup.data.user.registrationPending,true);assert.equal(signup.data.user.emailVerified,false);
      assert.equal((await call('private',undefined,signup.data.token,client)).status,403);
      assert.equal((await call('private',{},signup.data.token,client)).status,403);
      assert.equal((await call('auth/me',undefined,signup.data.token,client)).data.user.registrationPending,true);
      const login=await call('auth/login',{email,password},undefined,client);
      assert.equal(login.status,200);assert.equal((await call('private',undefined,login.data.token,client)).status,403);
      const renewed=await call('auth/refresh',{refreshToken:signup.data.refreshToken},undefined,client);
      assert.equal(renewed.status,200);assert.equal((await call('private',undefined,renewed.data.token,client)).status,403);
      assert.equal((await call('mobile-security/email/request',{},renewed.data.token,client)).status,200);
      assert.equal(mails.at(-1).client,client);
      const code=mails.at(-1).emailContent.code;
      assert.equal((await call('mobile-security/email/request',{},renewed.data.token,client)).status,429);
      const wrong=code==='111111'?'222222':'111111';
      assert.equal((await call('mobile-security/email/confirm',{code:wrong},renewed.data.token,client)).status,400);
      assert.equal((await call('private',undefined,renewed.data.token,client)).status,403);
      const confirmed=await call('mobile-security/email/confirm',{code},renewed.data.token,client);
      assert.equal(confirmed.status,200);assert.equal(confirmed.data.registrationPending,false);
      assert.equal((await call('private',undefined,renewed.data.token,client)).status,200);
      assert.equal((await call('mobile-security/email/confirm',{code},renewed.data.token,client)).status,400);
      const sends=mails.length;
      const later=await call('auth/login',{email,password},undefined,client);
      assert.equal(later.status,200);assert.equal(later.data.user.registrationPending,false);assert.equal(mails.length,sends);
      const saved=await User.findOne({email});assert.equal(saved.emailVerified,true);assert.equal(saved.registrationPending,false);
    });
    await t.test('existing optional two-factor authentication still applies independently',async()=>{
      const user=await User.create({name:'Two Factor',email:'two-factor@example.test',password,emailVerified:false,twoFactorEnabled:true});
      const login=await call('auth/login',{email:user.email,password});
      assert.equal(login.status,428);assert.equal(login.data.requiresTwoFactor,true);
      const complete=await call('auth/login',{email:user.email,password,twoFactorCode:mails.at(-1).emailContent.code});
      assert.equal(complete.status,200);assert.equal(complete.data.user.registrationPending,false);
    });
    await t.test('Google verification is required for a new account only; retry cannot skip it',async()=>{
      const first=await call('auth/google-web',{credential:'google-new'});
      assert.equal(first.status,428);assert.equal(first.data.requiresEmailVerification,true);assert.equal(first.data.token,undefined);
      const code=mails.at(-1).emailContent.code;
      assert.equal((await User.findOne({email:'google-new@example.test'})).registrationPending,true);
      const retry=await call('auth/google-web',{credential:'google-new'});
      assert.equal(retry.status,429);assert.equal(retry.data.token,undefined);
      const confirmed=await call('auth/google-web',{credential:'google-new',emailCode:code});
      assert.equal(confirmed.status,200);assert.equal(confirmed.data.user.registrationPending,false);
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
      assert.equal(first.status,428);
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
