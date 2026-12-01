// Lancer : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatWhatsAppNumber as f, buildMessage, whatsAppUrl, DEFAULT_TEMPLATE } from './whatsapp.js';

test('Sénégal : toutes les écritures donnent 221771234567', () => {
  ['77 123 45 67', '771234567', '77-123-45-67', '(77) 123.45.67', '+221 77 123 45 67', '+221771234567',
    '00221771234567', '00 221 77 123 45 67', '221771234567', ' 221 77 123 45 67 ', '(+221) 77 123 45 67',
    '77 123 45 67'].forEach((n) => assert.equal(f(n), '221771234567', n));
  assert.equal(f('33 821 00 00'), '221338210000');
});

test('numéros invalides ou ambigus : refusés', () => {
  ['12345', '', '   ', null, undefined, '77 123 45', '7712345678', '0771234567', '+221 12345', '+221 99 123 45 67',
    '22177123456', '2217712345678', 'abc', '77a1234567', '771234567 / 781234567', '77+1234567', '+', '00', '+0771234567',
    '0707123456', '1234567890123456'].forEach((n) => assert.equal(f(n), null, String(n)));
});

test('autres pays : indicatif gardé', () => {
  assert.equal(f('+225 07 07 12 34 56'), '2250707123456');
  assert.equal(f('00225 0707123456'), '2250707123456');
  assert.equal(f('2250707123456'), '2250707123456');
  assert.equal(f('+33 6 12 34 56 78'), '33612345678');
  assert.equal(f('+44 7911 123456'), '447911123456'); // pays hors liste, écrit avec +
  assert.equal(f('447911123456'), null);              // sans + : ambigu
  assert.equal(f('+225 07 12 34'), null);
});

test('indicatif par défaut du compte', () => {
  assert.equal(f('07 07 12 34 56', '225'), '2250707123456');
  assert.equal(f('06 12 34 56 78', '33'), '33612345678');
  assert.equal(f('76 12 34 56', '223'), '22376123456');
  assert.equal(f('77 123 45 67', '225'), '221771234567'); // forme sénégalaise
  assert.equal(f('+221 77 123 45 67', '225'), '221771234567');
});

const vars = { client: 'Fatou', boutique: 'Awa & Co', type: 'reçu', numero: 'ES-2026-0001', total: '9 500 Fr', lien: 'https://x.sn/d/abc' };

test('message par défaut', () => {
  assert.equal(buildMessage(DEFAULT_TEMPLATE, vars),
    "Bonjour Fatou, merci pour votre achat chez Awa & Co ! Voici votre reçu n° ES-2026-0001 d'un montant de 9 500 Fr : https://x.sn/d/abc");
});

test('nom vide : « Bonjour, »', () => {
  assert.ok(buildMessage('', { ...vars, client: '  ' }).startsWith('Bonjour, merci'));
});

test('lien toujours présent, nom piégé non interprété', () => {
  assert.equal(buildMessage('Merci !', vars), 'Merci ! https://x.sn/d/abc');
  assert.equal(buildMessage('{client} {lien}', { ...vars, client: '{lien} $&' }), '{lien} $& https://x.sn/d/abc');
  assert.equal(buildMessage('{inconnu} {lien}', vars), '{inconnu} https://x.sn/d/abc');
});

test('adresse wa.me encodée', () => {
  const u = new URL(whatsAppUrl('221771234567', 'Awa & Co : 100 % #1 é\nligne'));
  assert.equal(u.origin + u.pathname, 'https://wa.me/221771234567');
  assert.equal(u.searchParams.get('text'), 'Awa & Co : 100 % #1 é\nligne');
  assert.equal(u.hash, '');
});
