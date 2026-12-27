import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseClient } from './supabaseClient.js';

test('createSupabaseClient returns null when URL or publishable key is missing', () => {
  assert.equal(createSupabaseClient({ url: '', publishableKey: '' }), null);
  assert.equal(createSupabaseClient({ url: 'https://example.supabase.co', publishableKey: '' }), null);
  assert.equal(createSupabaseClient({ url: '', publishableKey: 'sb_publishable_test' }), null);
});

test('createSupabaseClient initializes a client with auth methods when configured', () => {
  const client = createSupabaseClient({
    url: 'https://example.supabase.co',
    publishableKey: 'sb_publishable_test_key',
  });
  assert.ok(client);
  assert.equal(typeof client.auth.signInWithPassword, 'function');
  assert.equal(typeof client.auth.signUp, 'function');
  assert.equal(typeof client.auth.signOut, 'function');
  assert.equal(typeof client.auth.getSession, 'function');
});
