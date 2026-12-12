(() => {
  'use strict';

  function init() {
    const home = document.getElementById('homeMain');
    if (!home) return;
    const pane = document.getElementById('adminGamesPane');
    const make = (tag, text) => {
      const node = document.createElement(tag);
      if (text) node.textContent = text;
      return node;
    };
    const panel = make('section');
    panel.id = 'zamnAdminGrants';
    panel.className = 'admin-grants';
    panel.hidden = true;
    const heading = make('h2','إدارة ألعاب العملاء');
    heading.id = 'adminGrantsTitle';
    heading.tabIndex = -1;
    panel.setAttribute('aria-labelledby',heading.id);

    const form = make('form');
    const modeLabel = make('label', 'البحث عن العميل');
    const mode = make('select');
    modeLabel.htmlFor = mode.id = 'adminGrantMode';
    for (const [value, title] of [['email','بالبريد الإلكتروني'],['phone','برقم الجوال']]) {
      const option = make('option', title);
      option.value = value;
      mode.append(option);
    }

    const label = make('label');
    const input = make('input');
    label.htmlFor = input.id = 'adminGrantIdentity';
    input.autocomplete = 'off';
    input.required = true;
    const search = make('button','بحث');
    search.type = 'submit';
    const field = (caption, control) => {
      const group = make('div');
      group.className = 'admin-grants-field';
      group.append(caption, control);
      return group;
    };
    if (pane) {
      form.append(field(modeLabel,mode),field(label,input),search);
    } else {
      mode.style.width = 'auto';
      mode.style.margin = '0';
      form.append(modeLabel,mode,label,input,search);
    }

    const today = make('div');
    today.className = 'admin-grants-today';
    const todayLabel = make('label','عملاء اليوم');
    todayLabel.id = 'adminGrantTodayLabel';
    const todayTrigger = make('button');
    const triggerName = make('span');
    triggerName.id = 'adminGrantTodayValue';
    const triggerEmail = make('bdi');
    triggerEmail.dir = 'ltr';
    triggerEmail.hidden = true;
    todayTrigger.append(triggerName,triggerEmail);
    todayLabel.htmlFor = todayTrigger.id = 'adminGrantToday';
    todayTrigger.type = 'button';
    todayTrigger.className = 'admin-customer-trigger';
    todayTrigger.setAttribute('aria-haspopup','dialog');
    todayTrigger.setAttribute('aria-controls','adminCustomerPicker');
    todayTrigger.setAttribute('aria-labelledby',todayLabel.id+' '+triggerName.id);
    const refreshToday = make('button','تحديث القائمة');
    refreshToday.type = 'button';
    refreshToday.className = 'admin-customer-refresh';
    today.append(todayLabel,todayTrigger,refreshToday);

    const picker = make('dialog');
    picker.id = 'adminCustomerPicker';
    picker.className = 'admin-customer-picker';
    const pickerTitle = make('h3','اختيار عميل');
    pickerTitle.id = 'adminCustomerPickerTitle';
    picker.setAttribute('aria-labelledby',pickerTitle.id);
    const closePicker = make('button','×');
    closePicker.type = 'button';
    closePicker.className = 'admin-customer-close';
    closePicker.setAttribute('aria-label','إغلاق اختيار العميل');
    const pickerHeader = make('header');
    pickerHeader.className = 'admin-customer-picker-header';
    pickerHeader.append(pickerTitle,closePicker);
    const filterLabel = make('label','ابحث بالاسم أو الإيميل');
    const filter = make('input');
    filter.type = 'search';
    filter.dir = 'auto';
    filter.autocomplete = 'off';
    filter.autofocus = true;
    filterLabel.htmlFor = filter.id = 'adminCustomerFilter';
    const filterField = field(filterLabel,filter);
    filterField.classList.add('admin-customer-filter');
    const matches = make('div');
    matches.className = 'admin-customer-list';
    const noMatches = make('p');
    noMatches.className = 'admin-customer-empty';
    noMatches.setAttribute('role','status');
    matches.append(noMatches);
    picker.append(pickerHeader,filterField,matches);

    const notice = make('p');
    notice.className = 'admin-grants-status';
    notice.setAttribute('role','status');
    const result = make('div');
    result.className = 'admin-grants-result';
    panel.append(heading);
    if (pane) {
      const intro = make('p','اختر عميلًا من القائمة أو ابحث عنه لعرض ألعابه وإضافة لعبة أو إزالتها من حسابه.');
      intro.className = 'admin-grants-intro';
      panel.append(intro);
    }
    panel.append(today, form, notice, result, picker);
    const inbox = home.querySelector('#supportInbox');
    if (pane) pane.append(panel);
    else if (inbox) inbox.before(panel);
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
    let suggestionsVersion = 0;
    let loadingToday = false;
    let customers = [];
    let selectedEmail = '';
    let todayMessage = 'اختر عميلًا بالاسم أو الإيميل';

    function syncPickerTrigger() {
      const customer = customers.find(item => item.email === selectedEmail);
      triggerName.textContent = customer?.name || todayMessage;
      triggerEmail.textContent = customer?.email || '';
      triggerEmail.hidden = !customer;
      todayTrigger.disabled = saving || !customers.length;
    }

    function chooseCustomer(customer) {
      if (!active || saving) return;
      selectedEmail = input.value = customer.email;
      syncPickerTrigger();
      picker.close();
      form.requestSubmit();
    }

    const normalize = text => text.toLowerCase().normalize('NFKD').replace(/[\p{M}\u0640]/gu,'');
    function filterCustomers() {
      const terms = normalize(filter.value).trim().split(/\s+/).filter(Boolean);
      const visible = customers.filter(customer => {
        const searchable = normalize(customer.name + ' ' + customer.email);
        return terms.every(term => searchable.includes(term));
      });
      noMatches.textContent = visible.length ? '' : 'ما لقينا عميلًا بالاسم أو الإيميل هذا.';
      const groups = [];
      for (const [registeredToday,title] of [[true,'سجّلوا اليوم'],[false,'دخلوا الموقع اليوم']]) {
        const group = make('div');
        group.className = 'admin-customer-group';
        for (const customer of visible.filter(item => item.registeredToday === registeredToday)) {
          const row = make('button');
          row.type = 'button';
          row.className = 'admin-customer-row';
          if (customer.email === selectedEmail) row.setAttribute('aria-current','true');
          const name = make('strong',customer.name);
          const email = make('bdi',customer.email);
          email.dir = 'ltr';
          row.append(name,email);
          row.addEventListener('click',()=>chooseCustomer(customer));
          group.append(row);
        }
        if (!group.childElementCount) continue;
        group.prepend(make('h4',title));
        groups.push(group);
      }
      matches.replaceChildren(noMatches,...groups);
      matches.scrollTop = 0;
    }

    async function loadToday() {
      if (!active || loadingToday) return;
      const requested = ++suggestionsVersion;
      loadingToday = refreshToday.disabled = true;
      customers = [];
      todayMessage = 'جارٍ تحميل القائمة…';
      syncPickerTrigger();
      try {
        const data = await window.ZamnSupport.request('GET',null,'?action=customer-suggestions');
        if (requested !== suggestionsVersion || !active) return;
        customers = data.customers;
        todayMessage = customers.length ? 'اختر عميلًا بالاسم أو الإيميل' : 'ما فيه عملاء مسجّلين أو زائرين اليوم';
      } catch {
        if (requested === suggestionsVersion && active) todayMessage = 'تعذّر تحميل عملاء اليوم';
      } finally {
        if (requested === suggestionsVersion) {
          loadingToday = refreshToday.disabled = false;
          syncPickerTrigger();
        }
      }
    }

    function reset() {
      version++;
      notice.textContent = '';
      result.replaceChildren();
    }
    function configure() {
      reset();
      const email = mode.value === 'email';
      today.hidden = !email;
      selectedEmail = '';
      syncPickerTrigger();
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
        syncPickerTrigger();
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
          syncPickerTrigger();
          sync();
        }
      }

      select.addEventListener('change',sync);
      grant.addEventListener('click',()=>change(true));
      revoke.addEventListener('click',()=>{
        const game = games.find(entry => entry.slug === select.value);
        if (!game?.owned || saving || !active) return;
        const question = 'إزالة «' + game.name + '» من حساب ' + contact.textContent + '؟';
        if (window.confirm(question + '\nلن يُحذف تقدّم اللعب أو سجل الشراء.')) change(false);
      });
      const customerHeading = make('h3',customer.name);
      customerHeading.tabIndex = -1;
      result.append(customerHeading,contact);
      if (pane) {
        const controls = make('div');
        controls.className = 'admin-grants-result-controls';
        controls.append(field(gameLabel,select),grant,revoke,state);
        result.append(controls);
      } else {
        result.append(gameLabel,select,state,grant,revoke);
      }
      sync();
    }

    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (!active || saving) return;
      reset();
      const requested = version;
      const chosen = Boolean(selectedEmail) && mode.value === 'email' && selectedEmail === input.value;
      notice.textContent = 'جارٍ البحث…';
      try {
        const data = await window.ZamnSupport.request('POST',{action:'customer-games',[mode.value]:input.value});
        if (version !== requested || !active) return;
        notice.textContent = '';
        render(data);
        if (chosen) result.querySelector('h3').focus();
      } catch (error) {
        if (version === requested && active) notice.textContent = messages[error.code] || error.message;
      }
    });
    mode.addEventListener('change',configure);
    input.addEventListener('input',()=>{
      selectedEmail = '';
      syncPickerTrigger();
      reset();
    });
    todayTrigger.addEventListener('click',()=>{
      filter.value = '';
      filterCustomers();
      picker.showModal();
    });
    closePicker.addEventListener('click',()=>picker.close());
    filter.addEventListener('input',filterCustomers);
    picker.addEventListener('keydown',event=>{
      const rows = [...matches.querySelectorAll('button')];
      const index = rows.indexOf(document.activeElement);
      if (event.key === 'Enter' && event.target === filter && rows.length === 1) {
        event.preventDefault();
        rows[0].click();
      } else if (event.key === 'ArrowDown' && (event.target === filter || index !== -1)) {
        event.preventDefault();
        rows[index+1]?.focus();
      } else if (event.key === 'ArrowUp' && index !== -1) {
        event.preventDefault();
        (rows[index-1] || filter).focus();
      }
    });
    window.addEventListener('zamn-admin-view',event=>{
      if (event.detail !== panel.id && picker.open) picker.close();
    });
    refreshToday.addEventListener('click',loadToday);
    window.addEventListener('zamn-admin-session',event=>{
      active = event.detail?.active === true;
      panel.hidden = !active;
      if (active) {
        loadToday();
      } else {
        if (picker.open) picker.close();
        suggestionsVersion++;
        loadingToday = refreshToday.disabled = false;
        customers = [];
        todayMessage = 'اختر عميلًا بالاسم أو الإيميل';
        configure();
      }
    });
    configure();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
