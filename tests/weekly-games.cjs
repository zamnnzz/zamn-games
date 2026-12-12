const assert=require('node:assert/strict');
const {period,rank,prefix}=require('../api/_lib/weekly-games');
const wed=Date.parse('2026-12-16T00:00:00+03:00');
const week=period(wed);
assert.equal(period(wed-1).next,wed);
assert.equal(week.end,wed);
assert.equal(week.start,Date.parse('2026-12-09T00:00:00+03:00'));
assert.equal(week.next,Date.parse('2026-12-23T00:00:00+03:00'));
assert.equal(prefix(0),'--------');
assert.ok(prefix(week.start)<prefix(wed));
const games=['a','b','c','d'].map((slug,id)=>({slug,id}));
const event=(gameId,analyticsId='one',offset=0,entryType='owned')=>({gameId,analyticsId,entryType,enteredAt:week.start+offset});
const rows=[event(1),event(1,'one',1800000),event(0,'one'),event(0,'two'),event(3,'one'),event(3,'one',1799999),event(2,'admin'),event(2,'one',0,'trial'),event(2,'one',-1),event(2,'one',wed-week.start),event(99)];
assert.deepEqual(rank(rows.reverse(),week,games,'admin'),['a','b','d']);
assert.deepEqual(rank(rows,period(week.next),games,'admin'),['c']);
assert.deepEqual(rank({},week,games,'admin'),[]);
console.log('Weekly ranking and Riyadh dates OK');
async function integration(){
  process.env.BAYNANA_EMAIL_SECRET='test-only-'.repeat(5);
  const path=require.resolve('../api/_lib/baynana-email-database');
  require.cache[path]={loaded:true,exports:{emailDatabase:()=>null}};
  const {weekly}=require('../api/_lib/weekly-games');
  let reads=0;
  const db={ref(name){
    assert.equal(name,'analytics/gameEntryLogs');
    return {orderByKey(){return this},startAt(){return this},endAt(){return this},
      async get(){reads++;return {val:()=>[event(1),event(3),event(7),event(1,'two')]}}};
  }};
  const [a,b]=await Promise.all([weekly(db,wed),weekly(db,wed+60)]);
  assert.equal(reads,1);
  assert.equal(a.slugs.length,3);
  assert.equal(a.slugs[0],'horof-bell');
  assert.deepEqual(a.slugs,b.slugs);
  assert.deepEqual((await weekly(db,week.next)).slugs,[]);
  assert.equal(reads,2);
  console.log('Weekly snapshot, rollover and empty result OK');
}
integration().catch(err=>{console.error(err);process.exitCode=1});
