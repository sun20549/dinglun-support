/* 照會大師 線上付款共用程式（checkout.html、pay-result.html）。2026-11-30
 * 登入：Supabase（dinglun-license）帳號密碼 → access token 只存在這個分頁的 sessionStorage。
 * 付款 API：Supabase Edge Function zhaohui-pay（金額、到期日都由伺服器決定）。 */
(function () {
  'use strict';
  // 從 support.rex1688.com 進來的導到品牌網址（綠界付款後會導回品牌網址，登入狀態要在同一個網域）
  if (location.hostname === 'support.rex1688.com' || location.hostname === 'support.hone.com.tw') {
    location.replace('https://zhaohui.hone.com.tw' + location.pathname + location.search);
    return;
  }
  // 本機預覽（zhaohui-pay/scripts/dev-server.mjs）改打假的 Supabase；正式網域不受影響
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var SUPABASE_URL = LOCAL ? location.origin + '/__sb' : 'https://zckcftmeiwaitnyogjuk.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_O1uR23Tqqr6K93peKhqvvw_xPu7ZbAv';
  var API = SUPABASE_URL + '/functions/v1/zhaohui-pay';
  var TOK = 'zh_pay_tok';

  var ERR = {
    login_required: '登入已逾時，請重新登入。',
    must_agree: '請先勾選兩個同意項目。',
    terms_changed: '條款剛更新，請重新整理頁面後再結帳。',
    bad_invoice: '發票資料格式不正確，請檢查手機條碼、捐贈碼或統一編號。',
    bad_plan: '方案不正確，請重新選擇。',
    bad_pay_method: '請選擇付款方式。',
    account_disabled: '這個帳號目前停用中，請聯絡顧問。',
    no_license_account: '找不到這個帳號的授權資料，請聯絡顧問。',
    too_many_orders: '短時間內建立太多筆訂單，請 10 分鐘後再試。',
    not_configured: '線上付款尚未開放，請聯絡顧問。',
    forbidden_origin: '請從 zhaohui.hone.com.tw 結帳。',
    not_found: '找不到這筆訂單（請用付款時的帳號登入）。',
    device_change_needs_consultant: '帳號還有 7 天以上才到期，線上只能續購相同電腦數的方案；要增減電腦數請聯絡顧問 (04)2321-9123。',
  };

  function token() { try { return sessionStorage.getItem(TOK); } catch (e) { return null; } }
  function setToken(t) { try { t ? sessionStorage.setItem(TOK, t) : sessionStorage.removeItem(TOK); } catch (e) { /* 無痕模式 */ } }

  function apiErr(r, data) {
    var code = data && data.error;
    var e = new Error(ERR[code] || (data && (data.msg || data.error_description || data.message)) || ('連線失敗（HTTP ' + r.status + '）'));
    e.status = r.status; e.code = code; e.data = data;
    return e;
  }

  async function call(method, path, body) {
    var h = { 'content-type': 'application/json' };
    var t = token();
    if (t) h.authorization = 'Bearer ' + t;
    var r = await fetch(API + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined });
    var data = null; try { data = await r.json(); } catch (e) { /* 空 */ }
    if (r.status === 401) setToken(null);
    if (!r.ok) throw apiErr(r, data);
    return data;
  }

  async function login(email, password) {
    var r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ email: email, password: password }),
    });
    var d = null; try { d = await r.json(); } catch (e) { /* 空 */ }
    if (!r.ok || !d || !d.access_token) {
      var m = d && (d.error_code || d.error);
      throw new Error(m === 'invalid_credentials' || m === 'invalid_grant' ? '帳號或密碼不正確。' : '登入失敗，請稍後再試。');
    }
    setToken(d.access_token);
  }

  async function logout() {
    var t = token();
    setToken(null);
    if (t) { try { await fetch(SUPABASE_URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: SUPABASE_KEY, authorization: 'Bearer ' + t } }); } catch (e) { /* 略過 */ } }
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });
  }
  function money(n) { return 'NT$' + Number(n).toLocaleString('en-US'); }

  // 登入表單：綁定 #loginForm（#loginEmail、#loginPw、#loginMsg），成功後呼叫 onDone
  function bindLogin(onDone) {
    var f = document.getElementById('loginForm');
    if (!f) return;
    f.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var msg = document.getElementById('loginMsg');
      var btn = f.querySelector('button[type=submit]');
      msg.textContent = ''; btn.disabled = true; btn.textContent = '登入中…';
      try {
        await login(document.getElementById('loginEmail').value.trim(), document.getElementById('loginPw').value);
        document.getElementById('loginPw').value = '';
        await onDone();
      } catch (e) { msg.textContent = e.message; }
      btn.disabled = false; btn.textContent = '登入';
    });
  }

  window.ZhPay = { call: call, token: token, logout: logout, bindLogin: bindLogin, fmtDate: fmtDate, money: money };
})();
