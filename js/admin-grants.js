(() => {
  'use strict';

  function init() {
    const home = document.getElementById('homeMain');
    if (!home) return;
    const make = (tag, text) => {
      const node = document.createElement(tag);
      if (text) node.textContent = text;
      return node;
    };
    const panel = make('section');
    panel.id = 'zamnAdminGrants';
    panel.className = 'admin-grants';
    panel.hidden = true;

    const form = make('form');
    const modeLabel = make('label', 'البحث عن العميل');
    const mode = make('select');
    modeLabel.htmlFor = mode.id = 'adminGrantMode';
    for (const [value, title] of [['email','بالبريد الإلكتروني'],['phone','برقم الجوال']]) {
      const option = make('option', title);
      option.value = value;
      mode.append(option);
    }
    mode.style.width = 'auto';
    mode.style.margin = '0';

    const label = make('label');
    const input = make('input');
    label.htmlFor = input.id = 'adminGrantIdentity';
    input.autocomplete = 'off';
    input.required = true;
    const search = make('button','بحث');
    search.type = 'submit';
    form.append(modeLabel,mode,label,input,search);

    const notice = make('p');
    notice.setAttribute('role','status');
    const result = make('div');
    panel.append(make('h2','إدارة ألعاب العملاء'), form, notice, result);
    const inbox = home.querySelector('#supportInbox');
    if (inbox) inbox.before(panel);
    else home.append(panel);

    const messages = {
      unauthorized:'انتهت جلسة الإدارة. سجّل الدخول مرة ثانية.',
      invalid_email:'أدخل بريدًا إلكترونيًا صحيحًا.',
      email_account_not_found:'ما لقينا حساب زامن موثّقًا بهذا الإيميل.',
      customer_not_found:'هذا الرقم غير مسجل في الموقع.',
      invalid_phone:'أدخل رقم جوال صحيحًا.',
      invalid_game:'اختر لعبة صحيحة.'
    };
    let active = false;
    let version = 0;
    let saving = false;

    function reset() {
      version++;
      notice.textContent = '';
      result.replaceChildren();
    }
    function configure() {
      reset();
      const email = mode.value === 'email';
      label.textContent = email ? 'إيميل العميل' : 'رقم جوال العميل';
      input.type = email ? 'email' : 'tel';
      input.maxLength = email ? 254 : 32;
      input.placeholder = email ? 'name@example.com' : '05xxxxxxxx';
      input.value = '';
    }

    function render({ customer, games }, selected) {
      result.replaceChildren();
      const byEmail = Boolean(customer.email);
      const identity = byEmail ? {email:customer.email} : {phone:customer.phone};
      const contact = make('bdi', byEmail ? customer.email : '+' + customer.phone);
      contact.dir = 'ltr';
      const gameLabel = make('label','اللعبة');
      const select = make('select');
      gameLabel.htmlFor = select.id = 'adminGrantGame';
      for (const game of games) {
        const option = make('option', game.name + (game.owned ? ' — مملوكة' : ''));
        option.value = game.slug;
        select.append(option);
      }
      if (selected) select.value = selected;
      const grant = make('button', byEmail ? 'إضافة اللعبة' : 'تفعيل اللعبة');
      const revoke = make('button','إزالة اللعبة');
      grant.type = revoke.type = 'button';
      revoke.className = 'admin-grants-remove';
      revoke.hidden = byEmail;
      const state = make('p');
      function sync() {
        const game = games.find(entry => entry.slug === select.value);
        grant.disabled = saving || game.owned;
        revoke.disabled = saving || !game.owned;
        state.textContent = game.owned ? 'اللعبة موجودة في حساب العميل.' : '';
      }

      async function change(enabled) {
        if (saving || !active) return;
        const game = games.find(entry => entry.slug === select.value);
        const requested = ++version;
        saving = mode.disabled = input.disabled = search.disabled = select.disabled = true;
        sync();
        notice.textContent = 'جارٍ حفظ التعديل…';
        try {
          const updated = await window.ZamnSupport.request('POST',{action:'set-customer-game',...identity,slug:game.slug,enabled});
          if (version !== requested || !active) return;
          saving = false;
          render(updated, game.slug);
          notice.textContent = enabled
            ? 'تمت إضافة ' + game.name + ' إلى حساب ' + customer.name + '.'
            : 'تمت إزالة ' + game.name + ' من حساب ' + customer.name + '.';
          window.dispatchEvent(new CustomEvent('zamn-admin-games-changed'));
        } catch (error) {
          if (version === requested && active) notice.textContent = messages[error.code] || error.message;
        } finally {
          saving = mode.disabled = input.disabled = search.disabled = select.disabled = false;
          sync();
        }
      }

      select.addEventListener('change',sync);
      grant.addEventListener('click',()=>change(true));
      revoke.addEventListener('click',()=>change(false));
      result.append(make('h3',customer.name),contact,gameLabel,select,state,grant,revoke);
      sync();
    }

    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (!active || saving) return;
      reset();
      const requested = version;
      notice.textContent = 'جارٍ البحث…';
      try {
        const data = await window.ZamnSupport.request('POST',{action:'customer-games',[mode.value]:input.value});
        if (version !== requested || !active) return;
        notice.textContent = '';
        render(data);
      } catch (error) {
        if (version === requested && active) notice.textContent = messages[error.code] || error.message;
      }
    });
    mode.addEventListener('change',configure);
    input.addEventListener('input',reset);
    window.addEventListener('zamn-admin-session',event=>{
      active = event.detail?.active === true;
      panel.hidden = !active;
      if (!active) configure();
    });
    configure();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
