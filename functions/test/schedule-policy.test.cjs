const {test}=require('node:test');const assert=require('node:assert/strict');const {withinSchedule}=require('../lib/schedule-policy');
const schedule={timeZone:'Africa/Addis_Ababa',dayOfWeek:'Monday',startTime:'10:00',endTime:'11:00'};
test('recurring windows use institution wall time and exact duration boundaries',()=>{
 const start=Date.parse('2026-12-14T07:00:00Z');assert.equal(withinSchedule(schedule,start,3600000),true);assert.equal(withinSchedule(schedule,start+1,3600000),false);assert.equal(withinSchedule(schedule,start-1,1000),false);assert.equal(withinSchedule(schedule,start+3600000,1000),false);assert.equal(withinSchedule(schedule,start+86400000,1000),false);
});
test('invalid zones, overnight ranges and midnight-crossing sessions fail closed',()=>{
 assert.equal(withinSchedule({...schedule,timeZone:'Invalid/Zone'},Date.now(),60000),false);assert.equal(withinSchedule({...schedule,startTime:'23:00',endTime:'01:00'},Date.now(),60000),false);
});
