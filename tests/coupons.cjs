const assert=require('node:assert/strict'),fs=require('fs');
const {manage,quote}=require('../api/_lib/coupons');
const src=fs.readFileSync('tests/gifts.cjs','utf8');
const db=Function(src.slice(src.indexOf('function mockDb'),src.indexOf('// Exercise'))+'return mockDb()')();
const call=(operation,data={})=>manage(db,{code:'zamn20',operation,...data},(status,body)=>({status,...body}));
(async()=>{
  for(const code of ['a','a/b','ab.c','  '])assert.equal((await call('create',{code,type:'fixed',value:1})).status,422);
  const create=(data={})=>call('create',{type:'percent',value:20,days:7,...data});
  assert.equal((await create({value:100})).status,422);
  assert.equal((await create({days:-1})).status,422);
  const {normalize}=require('../api/_lib/coupons');
  for(const ch of 'ابتثجحخدذرزسشصضطظعغفقكلمنهويءأإآؤئةى')assert.equal(normalize('زم'+ch),'زم'+ch);
  assert.equal(normalize('هَـدِيَّة'),'هدية');
  assert.equal(normalize('عیدکم'),'عيدكم');
  assert.equal(normalize('ــَــ'),null);
  assert.equal(normalize(' زامن٢٠ '),'زامن20');
  assert.equal(normalize('عيد-x۲'),'عيد-X2');
  assert.equal(normalize('ا\u0654لعاب'),'ألعاب');
  for(const code of ['زم','خصم خصم','عرض/١','عيد.١','عيد،خصم','عيد\u202e','ز'.repeat(25)])assert.equal(normalize(code),null);
  assert.equal((await create()).status,201);
  assert.equal((await create({code:'ZAMN20'})).status,409);
  const price=async()=>quote((await call('list')).rows.find(r=>r.code==='ZAMN20'),2798);
  assert.equal(await price(),2238);
  await call('toggle',{active:false});assert.equal(await price(),null);
  await call('toggle',{active:true});assert.equal(await price(),2238);
  await create({code:'SAVE5',type:'fixed',value:500});
  const row=(await call('list')).rows.find(r=>r.code==='SAVE5');
  assert.equal(quote(row,2798),2298);
  assert.equal(quote(row,500),null);
  assert.equal(quote(row,2798,Date.parse('2099-01-01T21:00:00Z')),null);
  const {use,list}=require('../api/_lib/coupons');
  const store=async()=>(await list(db,true)).rows;
  const cold={ref(path){
    const ref=db.ref(path);
    return {...ref,transaction(fn){
      assert.equal(fn(null),null);
      return ref.transaction(fn);
    }};
  }};
  const update=(operation,fields)=>manage(cold,{operation,code:'ZAMN20',...fields},(status,r)=>({status,...r}));
  for(const [operation,fields,count,total] of [
    ['visibility',{visible:true},1,2238],
    ['toggle',{active:false},0,null],
    ['toggle',{active:false},0,null],
    ['toggle',{active:true},1,2238],
    ['visibility',{visible:false},0,2238]
  ]){
    assert.equal((await update(operation,fields)).status,200);
    assert.equal((await store()).length,count);
    assert.equal(await price(),total);
  }
  assert.equal((await create({code:'خصم٢٠',visible:true})).status,201);
  assert.equal((await create({code:'خصم20'})).status,409);
  const published=async()=>(await require('../api/_lib/coupons').list(db,true)).rows.map(r=>r.code);
  assert.deepEqual(await published(),['خصم20']);
  await update('toggle',{code:'خصم٢٠',active:false});
  assert.deepEqual(await published(),[]);
  await update('toggle',{code:'خصم20',active:true});
  await update('visibility',{code:'خصم٢٠',visible:false});
  assert.deepEqual(await published(),[]);
  assert.equal((await update('toggle',{code:'ABSENT',active:false})).status,404);
  assert.equal((await store()).length,0);
  assert.equal((await create({code:'BIG',perUser:4,globalLimit:3})).status,422);
  await create({code:'HALF',value:50,cap:100,minimum:1100,visible:true,perUser:1,globalLimit:2,days:2});
  const [half]=await store();
  assert.equal(half.expiresAt-half.createdAt,172800000);
  assert.equal(quote(half,1000),null);assert.equal(quote(half,1100),1000);
  assert.equal(quote(half,2798),2698);
  assert.equal(quote(half,2798,half.expiresAt),null);
  await call('visibility',{code:'HALF',visible:false});assert.equal((await store()).length,0);
  await call('visibility',{code:'HALF',visible:true});
  await call('toggle',{code:'HALF',active:false});assert.equal(await use(db,'HALF',2798,'a','a'),null);
  await call('toggle',{code:'HALF',active:true});
  assert.deepEqual(await Promise.all(['1','1','2'].map(o=>use(db,'half',2798,'a',o))),[2698,2698,null]);
  assert(!('users' in (await store())[0]));
  assert.deepEqual(await Promise.all(['b','c'].map(u=>use(db,'HALF',2798,u,u))),[2698,null]);
  assert.equal((await store()).length,0);
  console.log('coupon tests passed');
})();
