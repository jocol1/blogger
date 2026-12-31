(async (page, base = 'http://localhost:3617') => {
  // Creates an account, so point it at a server with throwaway data.
  const assert = require('node:assert/strict');
  const form = page.locator('#content form');
  const submit = form.locator('[type=submit]');
  const password = 'test-only-password';
  await page.goto(base + '/len');
  await page.locator('#account').click();
  assert.equal(await submit.innerText(), 'Đăng nhập');
  assert.equal(await form.locator('[name=again]').count(), 0);
  await form.locator('[name=name]').fill('Lộc Thử');
  await form.locator('[name=password]').fill(password);
  await submit.click();
  await form.locator('.error', { hasText: 'Chưa có tài khoản' }).waitFor();
  await page.locator('[data-do=toggle]').click();
  assert.equal(await form.locator('[name=name]').inputValue(), 'Lộc Thử');
  await form.locator('[name=password]').fill(password);
  await form.locator('[name=again]').fill(password + '1');
  await submit.click();
  await form.locator('.error', { hasText: 'chưa giống nhau' }).waitFor();
  await form.locator('[data-peek]').check();
  assert.equal(await form.locator('[name=again]').getAttribute('type'), 'text');
  await form.locator('[name=again]').fill(password);
  await submit.click();
  await page.locator('#account', { hasText: 'Lộc Thử' }).click();
  await page.locator('[data-do=logout]').click();
  await page.locator('#account', { hasText: 'Đăng nhập' }).click();
  await form.locator('[name=name]').fill('locthu');
  await form.locator('[name=password]').fill('wrong-password');
  await submit.click();
  await form.locator('.error', { hasText: 'mật khẩu chưa đúng' }).waitFor();
  await form.locator('[name=password]').fill(password);
  await submit.click();
  await page.locator('#account', { hasText: 'Lộc Thử' }).waitFor();
  return 'Sign-in first, sign-up confirms the password';
})
