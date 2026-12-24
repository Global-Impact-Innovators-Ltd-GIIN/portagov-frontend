const assert=require('assert'); const fs=require('fs');
const app=fs.readFileSync('src/portagov/App.tsx','utf8');
let n=0; const t=(name,fn)=>{fn();n++;console.log('ok',name)};
// strip types crudely: helper has only interfaces/types; use ts via node strip
const {filterServices,feeInBand,finderActive}=require('../src/portagov/citizenFinder.ts');
const svc=[
 {id:'a',name:'New passport',ministryId:'fa',blurb:'travel',about:'apply',requirements:['Birth certificate'],visitType:'Biometrics appointment'},
 {id:'b',name:'Police report',ministryId:'pol',blurb:'report',about:'online',requirements:['Statement'],visitType:'Fully online'},
 {id:'c',name:'Business registration',ministryId:'com',blurb:'company',about:'register',requirements:['Articles'],visitType:'Fully online'}];
const names=id=>({fa:'Foreign Affairs',pol:'Police',com:'Commerce'}[id]);
const fees=id=>({a:50,b:0,c:100}[id]); const coll=id=>'Monrovia';
const F=(o)=>Object.assign({query:'',ministryId:'',feeBand:'',visitType:''},o);
t('search by document word',()=>assert.deepStrictEqual(filterServices(svc,F({query:'birth'}),names,fees,coll).map(s=>s.id),['a']));
t('search multi word all must match',()=>assert.strictEqual(filterServices(svc,F({query:'passport police'}),names,fees,coll).length,0));
t('ministry filter',()=>assert.deepStrictEqual(filterServices(svc,F({ministryId:'pol'}),names,fees,coll).map(s=>s.id),['b']));
t('free band',()=>assert.deepStrictEqual(filterServices(svc,F({feeBand:'free'}),names,fees,coll).map(s=>s.id),['b']));
t('mid band includes 50',()=>assert.ok(feeInBand(50,'mid')&&!feeInBand(51,'mid')));
t('high band',()=>assert.deepStrictEqual(filterServices(svc,F({feeBand:'high'}),names,fees,coll).map(s=>s.id),['c']));
t('visit filter combined',()=>assert.deepStrictEqual(filterServices(svc,F({visitType:'Fully online',feeBand:'free'}),names,fees,coll).map(s=>s.id),['b']));
t('unknown band matches nothing',()=>assert.strictEqual(feeInBand(5,'bogus'),false));
t('active detection',()=>assert.ok(!finderActive(F({}))&&finderActive(F({feeBand:'free'}))));
t('home messages card',()=>assert.ok(app.includes('My messages')&&app.includes('api.listMessages({ profileId: profile.id })')));
t('home receipts card',()=>assert.ok(app.includes('My receipts')&&app.includes('href="#/payments"')));
t('home error states honest',()=>assert.ok(app.includes('Messages could not load')&&app.includes('Receipts could not load')));
t('finder filters labelled',()=>assert.ok(app.includes('finder-ministry')&&app.includes('finder-fee')&&app.includes('finder-visit')));
t('finder count live region',()=>assert.ok(app.includes('aria-live="polite"')&&app.includes('Clear search and filters')));
t('journey visible not in details',()=>{const i=app.indexOf('<ServiceJourney service={s} />');const d=app.indexOf('Fee history and currency converter');assert.ok(i>0&&i<d)});
t('validity honest no invented years',()=>assert.ok(app.includes('How long it stays valid')&&app.includes('expiry date is printed on the issued document')));
t('no long dashes in new copy',()=>assert.ok(!/[—–]/.test(app.slice(app.indexOf('function FinderSection'),app.indexOf('fraud warning')))));
console.log(n+' passed');
