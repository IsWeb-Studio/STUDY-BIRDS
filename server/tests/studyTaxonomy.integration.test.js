const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const {categoryFor,fieldGroups} = require('../src/utils/studyTaxonomy');

test('classification avoids misleading substrings and honors the latest explicit override',()=>{
  assert.equal(categoryFor('الرياضيات التطبيقية'),'science');
  assert.equal(categoryFor('هندسة الاتصالات'),'engineering');
  assert.equal(categoryFor('الذكاء الاصطناعي'),'computing');
  assert.equal(categoryFor('الهندسة المدنية'),'engineering');
  assert.notEqual(categoryFor('تطبيقات الحاسوب'),'health');
  assert.notEqual(categoryFor('International Business'),'arts');
  assert.equal(categoryFor('تخصص جديد غير معروف'),'other');
  const groups=fieldGroups([
    {name:'  الهندسة المدنية ',categoryKey:'science',updatedAt:'2020'},
    {name:'الهندسة المدنية',categoryKey:'engineering',updatedAt:'2026'},
  ]);
  assert.equal(groups.length,1);assert.equal(groups[0].aliases.length,2);
  assert.equal(groups[0].categoryKey,'engineering');
});

test('hierarchy uses existing offers, combines filters, and supports revision-protected admin correction', {skip:!process.env.TAXONOMY_TEST_URI}, async t=>{
  const uri=process.env.TAXONOMY_TEST_URI;assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:/);
  let server;
  try{
    await mongoose.connect(uri,{dbName:'taxonomy_isolated'});
    const StudyField=require('../src/models/StudyField');
    const Program=require('../src/models/Program');
    const University=require('../src/models/University');
    require('../src/models/Country');
    const countryA=new mongoose.Types.ObjectId(),countryB=new mongoose.Types.ObjectId();
    const [a,b]=await University.create([{name:'University A',slug:'uni-a',country:countryA},{name:'University B',slug:'uni-b',country:countryB}]);
    const [civil]=await StudyField.create([{name:'الهندسة المدنية'},{name:'الهندسة المدنية'},{name:'علم النفس'}]);
    // Include a historical spacing alias and a program field absent from StudyField.
    await StudyField.collection.insertOne({name:' الهندسة المدنية ',updatedAt:new Date()});
    const offers=await Program.create([
      {title:'Civil Engineering',slug:'civil-a',university:a._id,degreeLevel:'Bachelor',fieldOfStudy:'الهندسة المدنية',language:'English',tuition:1000},
      {title:'Civil Engineering',slug:'civil-b',university:b._id,degreeLevel:'Bachelor',fieldOfStudy:' الهندسة المدنية ',language:'English',tuition:2000},
      {title:'Psychology',slug:'psych-a',university:a._id,degreeLevel:'Bachelor',fieldOfStudy:'علم النفس',language:'English',tuition:1500},
      {title:'Computer Science',slug:'cs-a',university:a._id,degreeLevel:'Master',fieldOfStudy:'علوم الحاسوب',fieldsOfStudy:['الذكاء الاصطناعي'],language:'English',tuition:3000},
    ]);
    const {getPrograms,getProgramFilterOptions}=require('../src/controllers/programController');
    const {updateStudyField}=require('../src/controllers/studyFieldController');
    const app=express();app.use(express.json());
    app.get('/programs/filter-options',getProgramFilterOptions);app.get('/programs',getPrograms);
    app.put('/fields/:id',updateStudyField);app.use(require('../src/middleware/errorMiddleware').errorHandler);
    server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
    const call=async(path,params={})=>{
      const res=await fetch(`http://127.0.0.1:${server.address().port}${path}?${new URLSearchParams(params)}`);
      assert.equal(res.status,200);return res.json();
    };
    await t.test('deduplicated specialty choices include fields known only to programs',async()=>{
      const metadata=await call('/programs/filter-options');
      assert.equal(metadata.fields.filter(row=>row.name.trim()==='الهندسة المدنية').length,1);
      assert.equal(metadata.fields.find(row=>row.name==='علوم الحاسوب').categoryKey,'computing');
      assert.equal(metadata.programTitles.filter(title=>title==='Civil Engineering').length,1);
      assert.ok(metadata.categories.length<metadata.categoryChoices.length);
    });
    await t.test('main field + specialty + selected program preserve separate university prices',async()=>{
      const rows=await call('/programs',{mainCategory:'engineering',fieldOfStudy:'الهندسة المدنية',programTitle:'Civil Engineering'});
      assert.deepEqual(rows.map(row=>row.tuition).sort((a,b)=>a-b),[1000,2000]);
      assert.deepEqual(rows.map(row=>row._id).sort(),offers.slice(0,2).map(row=>String(row._id)).sort());
      assert.ok(rows.every(row=>row.mainCategoryKey==='engineering'));
      const page=await call('/programs',{mainCategory:'engineering',limit:'1',page:'2'});
      assert.equal(page.items.length,1);assert.equal(page.pagination.total,2);
    });
    await t.test('country, university, tuition and keyword constraints cannot overwrite hierarchy',async()=>{
      const params={mainCategory:'engineering',fieldOfStudy:'الهندسة المدنية',university:String(a._id),tuitionMax:'1500'};
      assert.equal((await call('/programs',params)).length,1);
      assert.deepEqual((await call('/programs/filter-options',params)).programTitles,['Civil Engineering']);
      assert.equal((await call('/programs',{...params,country:String(countryB)})).length,0);
      assert.equal((await call('/programs',{...params,keyword:'Psychology',adminSearch:'true'})).length,0);
      assert.equal((await call('/programs',{mainCategory:'law'})).length,0);
      assert.equal((await call('/programs',{mainCategory:'computing',fieldOfStudy:'الذكاء الاصطناعي'})).length,1);
    });
    await t.test('reads never migrate/delete fields or programs; manual correction changes filter membership',async()=>{
      assert.equal(await Program.countDocuments(),4);assert.equal(await StudyField.countDocuments(),4);
      assert.equal(await StudyField.countDocuments({categoryKey:{$nin:['',null]}}),0);
      const res=await fetch(`http://127.0.0.1:${server.address().port}/fields/${civil._id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({categoryKey:'science',expectedVersion:0})});
      assert.equal(res.status,200);
      assert.equal((await call('/programs',{mainCategory:'engineering'})).length,0);
      assert.equal((await call('/programs',{mainCategory:'science'})).length,2);
      const stale=await fetch(`http://127.0.0.1:${server.address().port}/fields/${civil._id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({categoryKey:'health',expectedVersion:0})});
      assert.equal(stale.status,409);
    });
  }finally{if(server)await new Promise(resolve=>server.close(resolve));await mongoose.disconnect();}
});
