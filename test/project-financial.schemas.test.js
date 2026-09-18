const test=require('node:test');const assert=require('node:assert/strict');const schemas=require('../src/validators/project-financial.schemas');
test('financial schemas normalize currency and reject negative amounts',()=>{
 const parsed=schemas.updateCardFinancialSchema.parse({params:{boardId:'1',id:'2'},body:{currency:'usd',planned_cost:10,actual_cost:null,payment_status:'pending'}});
 assert.equal(parsed.body.currency,'USD');
 assert.equal(schemas.updateSprintFinancialSchema.safeParse({params:{boardId:1,sprintId:2},body:{currency:'USD',planned_cost:-1,actual_cost:0,amount_paid:0,pending_payments:0,note:null}}).success,false);
});
