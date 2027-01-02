import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supportEmail,openSupportEmail} from '../src/support-contact.mjs';

test('support opens a new email with the official address',async()=>{
 let opened;
 assert.equal(supportEmail,'support@trakytv.com');
 assert.equal(await openSupportEmail(async url=>{opened=url;},()=>assert.fail('Unexpected fallback')),true);
 assert.equal(opened,'mailto:support@trakytv.com');
});

test('when a mail handler is unavailable, support shows the address instead',async()=>{
 let fallback;
 assert.equal(await openSupportEmail(async()=>{throw Error('No mail handler');},address=>{fallback=address;}),false);
 assert.equal(fallback,'support@trakytv.com');
});

test('shared About settings exposes the support address and email action',()=>{
 const app=readFileSync(new URL('../App.js',import.meta.url),'utf8');
 const about=app.slice(app.indexOf('<SettingsSection title="ABOUT TRAKY">'));
 assert.match(about,/label="SUPPORT" description=\{supportEmail\}/);
 assert.match(about,/openSupportEmail\(url=>Linking\.openURL\(url\)/);
});
