const test = require('node:test');
const assert = require('node:assert/strict');
const { centreLabel, memberKey, requireCentre } = require('../utils/centres');
const routes = [
  {id:'a',name:'UDUMBIAM',supervisorId:'one'},
  {id:'b',name:'101-LATHUVADI',supervisorId:'two'},
  {id:'c',name:'J50-LATHUVADI',supervisorId:'three'},
];
const members = routes.map(r=>({routeId:r.id,id:'vendor-'+r.id,role:'VENDOR',memberId:'001',isActive:true}));
const match = (row,where) => Object.entries(where).every(([k,v])=>row[k]===v);
const prisma = {
  route: {
    findFirst:async({where})=>routes.find(r=>match(r,where)),
    findMany:async({where})=>routes.filter(r=>match(r,where)),
  },
  user: {
    findFirst:async({where:{route,...where}})=>members.find(m=>match(m,where) &&
      (!route || routes.some(r=>r.id===m.routeId && match(r,route)))),
  },
  dailyRecord:{findMany:async({where})=>members.filter(m=>m.routeId===where.vendor.routeId)},
};
function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename:id, loaded:true, exports };
}
stub('../utils/prisma', prisma);
stub('../middleware/auditLog', {createAuditLog:async()=>{}});
const { getRoutes } = require('../controllers/routeController');
const { createRecord, getAllRecords } = require('../controllers/recordController');
const response = () => ({code:200,status(c){this.code=c;return this;},json(data){this.data=data;}});
const operator = {role:'SUPERVISOR',id:'two'};
test('three centre labels preserve independent member numbering',()=>{
  assert.deepEqual(routes.map(r=>centreLabel(r.name)),['K50 · Udumbiam','K101 · Lathuvadi','J50 · Lathuvadi']);
  assert.equal(memberKey('001'),memberKey('1'));
  assert.notEqual(memberKey('10'),memberKey('1'));
});
test('only admin lists all centres and unassigned supervisors get none',async()=>{
  for (const [user,ids] of [[operator,['b']],[{role:'ADMIN'},['a','b','c']],[{role:'SUPERVISOR',id:'none'},[]]]) {
    const res=response();
    await getRoutes({user},res);
    assert.deepEqual(res.data.map(r=>r.id),ids);
  }
});
test('missing, unauthorized or reassigned centres cannot be used',async()=>{
  for (const method of ['GET','POST','PUT','DELETE']) {
    for (const [routeId,status] of [[undefined,400],['a',403],['c',403],['b',200]]) {
      const req={user:operator,method,query:{routeId},body:{routeId}};
      const res=response();
      let permitted=false;
      await requireCentre(req,res,()=>{permitted=true;});
      assert.equal(res.code,status);
      assert.equal(permitted,status===200);
    }
  }
});
test('even admin must match the chosen centre to the vendor when entering milk',async()=>{
  for (const user of [operator,{role:'ADMIN'}]) {
    const res=response();
    await createRecord({user,centreId:'b',body:{vendorId:'vendor-a'}},res);
    assert.equal(res.code,403);
  }
});
test('member 1 returns separate histories at all three centres',async()=>{
  for (const centreId of ['a','b','c']) {
    const res=response();
    await getAllRecords({user:{role:'ADMIN'},centreId,query:{}},res);
    assert.deepEqual(res.data.map(v=>v.id),['vendor-'+centreId]);
  }
});
