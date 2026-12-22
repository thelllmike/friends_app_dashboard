// Settings: notifications and emails to users, runtime flags/thresholds, premium plans and prices, admin accounts.
import { h, clear, api, auth, fmtDateTime, money, actionBtn, toast, titleCase } from '../lib.js';

const META = {
  maintenance_mode: ['Maintenance mode', 'Stops new matches. Use during upgrades.'],
  all_features_free: ['All features free', 'Everyone gets every Premium feature (gender filter, priority matching, nudity protection). Purchases are kept.'],
  suggested_topics: ['Suggested keywords', 'Shown on the home screen next to trending keywords, separated by commas.'],
  hidden_topics: ['Hidden keywords', 'Never matched on or shown as trending, separated by commas.'],
  chat_enabled: ['In-call text chat', 'Lets matched users send text messages.'],
  gender_filter_enabled: ['Gender filter (Premium)', 'Premium users can choose who they match with.'],
  country_filter_enabled: ['Country filter', 'Everyone can choose which country to match with (free).'],
  priority_matching_enabled: ['Priority matching (Premium)', 'Premium users are matched first.'],
  report_threshold: ['Reports before auto-ban', 'Different people reporting the same user within the window below.'],
  report_window_hours: ['Report window (hours)', 'How far back reports count toward the auto-ban.'],
  auto_ban_hours: ['Auto-ban length (hours)', 'How long an automatic ban lasts.'],
  country_fallback_seconds: ['Country fallback (seconds)', 'With a country filter, connect with anyone online if no one from that country is found within this time. 0 = only that country.'],
  online_alerts_enabled: ['"People are online" notifications', 'Send a push notification to phones that turned it on when lots of people are online. Never sent to someone already in the app.'],
  online_alerts_min_people: ['Notify when this many are online', 'Send the online notification once at least this many people are online.'],
  online_alerts_hours_between: ['Hours between notifications', 'Each phone gets the online notification at most once in this many hours.'],
  nudity_check_enabled: ['Nudity check on reports', 'Check the picture sent with a nudity report (NudeNet, on our server) and ban automatically when sure.'],
  nudity_ban_confidence: ['Auto-ban confidence (%)', 'Ban automatically when the nudity check is at least this sure. Lower scores go to the Reports queue.'],
  nudity_ban_days: ['Nudity ban (days)', 'Length of an automatic nudity ban. The second one is 3 times longer, later ones 10 times.'],
  evidence_keep_days: ['Keep report pictures (days)', 'Pictures sent with reports are deleted after this many days.'],
  recent_match_minutes: ['Rematch cooldown (minutes)', "Two people won't be matched again for this long. 0 turns it off."],
  supported_languages: ['App languages', 'Language codes, separated by commas.'],
};
const ROLES = ['analyst', 'moderator', 'admin', 'superadmin'];

function settingsCard() {
  const card = h('section', { class: 'card' }, h('div', { class: 'empty' }, 'Loading…'));
  const editable = auth.can('settings:manage');
  (async () => {
    let values;
    try { values = await api('/admin/settings'); } catch (e) { clear(card).append(h('div', { class: 'empty' }, e.message)); return; }
    const inputs = {};
    const rows = Object.keys(values).sort((a, b) => Object.keys(META).indexOf(a) - Object.keys(META).indexOf(b)).map((k) => {
      const v = values[k];
      const [label, help] = META[k] || [titleCase(k), ''];
      let ctl;
      if (typeof v === 'boolean') {
        const cb = h('input', { type: 'checkbox', checked: v, disabled: !editable, 'aria-label': label });
        inputs[k] = () => cb.checked;
        ctl = h('label', { class: 'switch' }, cb, h('span'));
      } else if (typeof v === 'number') {
        const i = h('input', { class: 'input', type: 'number', min: '0', step: '1', value: String(v), disabled: !editable, 'aria-label': label });
        inputs[k] = () => { const n = Number(i.value); if (!Number.isInteger(n) || n < 0) throw new Error(`${label} must be a whole number of 0 or more`); return n; };
        ctl = i;
      } else if (Array.isArray(v)) {
        const i = h('input', { class: 'input wide', value: v.join(', '), disabled: !editable, 'aria-label': label });
        inputs[k] = () => i.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
        ctl = i;
      } else {
        const i = h('input', { class: 'input wide', value: String(v ?? ''), disabled: !editable, 'aria-label': label });
        inputs[k] = () => i.value;
        ctl = i;
      }
      return h('div', { class: 'set-row' }, h('div', null, h('b', null, label), help ? h('small', null, help) : null), ctl);
    });
    clear(card).append(
      h('div', { class: 'card-head' }, h('h2', { class: 'dsp' }, 'App settings'),
        h('span', { class: 'muted' }, editable ? 'Changes reach every server within 30 seconds' : 'Read only for your role')),
      h('div', { style: { marginTop: '8px' } }, rows),
      editable ? h('div', { class: 'actions', style: { marginTop: '12px' } }, actionBtn('Save settings', 'pri', async () => {
        const changed = {};
        for (const [k, get] of Object.entries(inputs)) {
          const nv = get();
          if (JSON.stringify(nv) !== JSON.stringify(values[k])) changed[k] = nv;
        }
        if (!Object.keys(changed).length) { toast('Nothing changed'); return; }
        values = await api('/admin/settings', { method: 'PUT', body: { values: changed } });
        toast('Settings saved');
      })) : null);
  })();
  return card;
}

function plansCard() {
  const card = h('section', { class: 'card' }, h('div', { class: 'empty' }, 'Loading…'));
  const editable = auth.can('settings:manage');
  const load = async () => {
    let plans;
    try { plans = await api('/admin/plans'); } catch (e) { clear(card).append(h('div', { class: 'empty' }, e.message)); return; }
    clear(card).append(
      h('div', { class: 'card-head' }, h('h2', { class: 'dsp' }, 'Premium plans'),
        h('span', { class: 'muted' }, 'Prices shown in the app. Store prices are set in Google Play and App Store Connect.')),
      h('div', { class: 'table-wrap' }, h('table', { style: { minWidth: '760px' } },
        h('thead', null, h('tr', null, ['Plan', 'Price', 'Currency', 'Days', 'Badge', 'Google product', 'Apple product', 'Active', ''].map((t) => h('th', null, t)))),
        h('tbody', null, plans.map((p) => {
          const name = h('input', { class: 'input', value: p.name, disabled: !editable, style: { width: '120px' }, 'aria-label': 'Name' });
          const price = h('input', { class: 'input', type: 'number', min: '0', step: '0.01', value: (p.price_cents / 100).toFixed(2), disabled: !editable, style: { width: '100px' }, 'aria-label': 'Price' });
          const cur = h('input', { class: 'input', value: p.currency, maxlength: '3', disabled: !editable, style: { width: '72px' }, 'aria-label': 'Currency' });
          const dur = h('input', { class: 'input', type: 'number', min: '1', value: String(p.duration_days), disabled: !editable, style: { width: '80px' }, 'aria-label': 'Duration in days' });
          const badge = h('input', { class: 'input', value: p.badge || '', disabled: !editable, style: { width: '110px' }, placeholder: 'e.g. Best value', 'aria-label': 'Badge' });
          const gid = h('input', { class: 'input', value: p.google_product_id || '', disabled: !editable, style: { width: '150px' }, 'aria-label': 'Google product ID' });
          const aid = h('input', { class: 'input', value: p.apple_product_id || '', disabled: !editable, style: { width: '150px' }, 'aria-label': 'Apple product ID' });
          const active = h('input', { type: 'checkbox', checked: p.active, disabled: !editable, 'aria-label': 'Active' });
          return h('tr', null,
            h('td', null, name, h('div', { class: 'muted mono', style: { marginTop: '4px' } }, p.code)),
            h('td', null, price, h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '4px' } }, money(p.price_cents, p.currency))),
            h('td', null, cur), h('td', null, dur), h('td', null, badge), h('td', null, gid), h('td', null, aid),
            h('td', null, h('label', { class: 'switch' }, active, h('span'))),
            h('td', null, editable ? actionBtn('Save', 'sec sm', async () => {
              const cents = Math.round(Number(price.value) * 100);
              if (!Number.isFinite(cents) || cents < 0) throw new Error('Price must be 0 or more');
              if (!/^[A-Za-z]{3}$/.test(cur.value)) throw new Error('Currency must be a 3-letter code like USD');
              await api(`/admin/plans/${encodeURIComponent(p.code)}`, { method: 'PATCH', body: {
                name: name.value.trim() || p.name, price_cents: cents, currency: cur.value, duration_days: Number(dur.value),
                badge: badge.value.trim() || null, google_product_id: gid.value.trim() || null, apple_product_id: aid.value.trim() || null, active: active.checked } });
              toast(`${name.value} saved`);
              load();
            }) : null));
        })))));
  };
  load();
  return card;
}

function adminsCard() {
  const card = h('section', { class: 'card' }, h('div', { class: 'empty' }, 'Loading…'));
  const load = async () => {
    let admins;
    try { admins = await api('/admin/admins'); } catch (e) { clear(card).append(h('div', { class: 'empty' }, e.message)); return; }
    const email = h('input', { class: 'input', type: 'email', placeholder: 'name@company.com', autocomplete: 'off', 'aria-label': 'Email' });
    const pass = h('input', { class: 'input', type: 'password', placeholder: 'At least 12 characters', autocomplete: 'new-password', 'aria-label': 'Password' });
    const role = h('select', { class: 'input', 'aria-label': 'Role' }, ROLES.map((r) => h('option', { value: r, selected: r === 'moderator' }, titleCase(r))));
    clear(card).append(
      h('div', { class: 'card-head' }, h('h2', { class: 'dsp' }, 'Admin accounts'), h('span', { class: 'muted' }, 'Analyst: stats only · Moderator: users and reports · Admin: plus premium and settings · Superadmin: plus admins')),
      h('div', { class: 'table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, ['Email', 'Role', 'Status', 'Last sign-in'].map((t) => h('th', null, t)))),
        h('tbody', null, admins.map((a) => h('tr', null,
          h('td', null, a.email, a.id === auth.me.id ? h('span', { class: 'muted' }, ' (you)') : null),
          h('td', null, titleCase(a.role)),
          h('td', null, a.active ? 'Active' : h('span', { class: 'muted' }, 'Disabled')),
          h('td', { class: 'muted' }, a.last_login_at ? fmtDateTime(a.last_login_at) : 'Never')))))),
      h('h3', { style: { marginTop: '20px', fontSize: '15px' } }, 'Add an admin'),
      h('div', { class: 'form-grid', style: { marginTop: '10px' } },
        h('label', { class: 'field' }, 'Email', email), h('label', { class: 'field' }, 'Password', pass), h('label', { class: 'field' }, 'Role', role),
        actionBtn('Add admin', 'pri', async () => {
          if (!email.value.includes('@')) throw new Error('Enter a valid email');
          if (pass.value.length < 12) throw new Error('Password must be at least 12 characters');
          await api('/admin/admins', { method: 'POST', body: { email: email.value.trim(), password: pass.value, role: role.value } });
          toast('Admin added');
          load();
        })));
  };
  load();
  return card;
}

function pushCard() {
  const card = h('section', { class: 'card' }, h('div', { class: 'empty' }, 'Loading…'));
  const editable = auth.can('settings:manage');
  const load = async () => {
    let st;
    try { st = await api('/admin/push'); } catch (e) { clear(card).append(h('div', { class: 'empty' }, e.message)); return; }
    const title = h('input', { class: 'input wide', maxlength: '60', placeholder: 'e.g. Lots of people are online', disabled: !editable, 'aria-label': 'Notification title' });
    const body = h('textarea', { class: 'input wide', maxlength: '180', rows: '3', placeholder: 'e.g. Come say hi, it’s busy right now!', disabled: !editable,
      'aria-label': 'Notification message', style: { resize: 'vertical', minHeight: '72px', paddingTop: '10px' } });
    const count = h('small', { class: 'muted' }, '0 / 180');
    body.addEventListener('input', () => { count.textContent = `${body.value.length} / 180`; });
    let armed = null;
    const send = actionBtn(`Send to ${st.phones.toLocaleString()} ${st.phones === 1 ? 'phone' : 'phones'}`, 'pri', async (b) => {
      if (!title.value.trim() || !body.value.trim()) throw new Error('Write a title and a message');
      if (!armed) { // first click asks to confirm
        b.textContent = 'Click again to send now';
        armed = setTimeout(() => { armed = null; if (b.isConnected) b.textContent = `Send to ${st.phones.toLocaleString()} phones`; }, 5000);
        return;
      }
      clearTimeout(armed); armed = null;
      const r = await api('/admin/push/broadcast', { method: 'POST', body: { title: title.value.trim(), body: body.value.trim() } });
      toast(`Sent to ${r.sent.toLocaleString()} ${r.sent === 1 ? 'phone' : 'phones'}`);
      load();
    }, { disabled: !st.phones || st.next_send_in > 0 });
    clear(card).append(
      h('div', { class: 'card-head' }, h('h2', { class: 'dsp' }, 'Send a notification'),
        h('span', { class: 'muted' }, 'Goes only to phones that turned on notifications in the app')),
      editable ? h('div', { style: { display: 'grid', gap: '10px', marginTop: '10px', maxWidth: '560px' } },
        title, body, count,
        h('div', { class: 'actions' }, send,
          st.next_send_in > 0 ? h('span', { class: 'muted' }, `Next one possible in ${Math.ceil(st.next_send_in / 60)} min`)
            : !st.phones ? h('span', { class: 'muted' }, 'No phones have turned on notifications yet') : null))
        : h('p', { class: 'muted' }, `${st.phones.toLocaleString()} phones have notifications on. Your role can’t send.`),
      h('p', { class: 'muted', style: { marginTop: '10px', fontSize: '13px' } },
        'One notification every 30 minutes at most. The automatic “people are online” notification is set below.'));
  };
  load();
  return card;
}

const INVITE = {
  subject: 'Friends now works in your browser: add it to your home screen',
  body: 'Hi!\n\nYou can now use Friends straight from your phone’s browser, no app store needed.\n\n'
    + 'Open the link below, then tap Install (Android) or Share → Add to Home Screen (iPhone). '
    + 'Friends gets its own icon and opens full screen, just like an app.\n\nSee you there!',
  button: 'Open Friends',
};

function emailCard() {
  const card = h('section', { class: 'card' }, h('div', { class: 'empty' }, 'Loading…'));
  const editable = auth.can('settings:manage');
  let poll = null;
  const load = async () => {
    clearTimeout(poll);
    if (!card.isConnected && poll) return; // left the page
    let st;
    try { st = await api('/admin/email'); } catch (e) { clear(card).append(h('div', { class: 'empty' }, e.message)); return; }
    const c = st.campaign;
    const running = c && c.status === 'running';
    if (running) poll = setTimeout(load, 3000);

    const subject = h('input', { class: 'input wide', maxlength: '120', value: INVITE.subject, disabled: !editable, 'aria-label': 'Email subject' });
    const body = h('textarea', { class: 'input wide', maxlength: '5000', rows: '8', disabled: !editable, 'aria-label': 'Email message',
      style: { resize: 'vertical', minHeight: '140px', paddingTop: '10px' } });
    body.value = INVITE.body;
    const button = h('input', { class: 'input', maxlength: '40', value: INVITE.button, disabled: !editable, 'aria-label': 'Button text' });
    const url = h('input', { class: 'input wide', maxlength: '500', value: st.app_url, disabled: !editable, 'aria-label': 'Button link' });
    const content = () => {
      if (!subject.value.trim() || !body.value.trim() || !button.value.trim()) throw new Error('Write a subject, a message and the button text');
      return { subject: subject.value.trim(), body: body.value.trim(), button_text: button.value.trim(), button_url: url.value.trim() || null };
    };
    const test = actionBtn('Send a test to me', 'sec', async () => {
      const r = await api('/admin/email/test', { method: 'POST', body: content() });
      toast(`Test sent to ${r.sent_to}`);
    }, { disabled: !st.configured });
    const label = `Send to ${st.users.toLocaleString()} ${st.users === 1 ? 'user' : 'users'}`;
    let armed = null;
    const send = actionBtn(label, 'pri', async (b) => {
      const msg = content();
      if (!armed) { // first click asks to confirm
        b.textContent = 'Click again to email everyone';
        armed = setTimeout(() => { armed = null; if (b.isConnected) b.textContent = label; }, 5000);
        return;
      }
      clearTimeout(armed); armed = null;
      const r = await api('/admin/email/broadcast', { method: 'POST', body: msg });
      toast(`Sending to ${r.total.toLocaleString()} users…`);
      load();
    }, { disabled: !st.configured || !st.users || st.next_send_in > 0 || running });

    const status = c ? h('div', { style: { marginTop: '10px', display: 'grid', gap: '6px' } }, ...[
      h('p', { class: 'muted' },
        `Last email “${c.subject}”: `,
        h('b', null, { running: 'sending', done: 'finished', failed: 'stopped (SMTP login failed)',
          stopped: 'stopped (the server restarted)', interrupted: 'interrupted (the server restarted)',
          paused: 'paused (the email provider is refusing)' }[c.status] || c.status),
        ` · ${c.sent.toLocaleString()} of ${c.total.toLocaleString()} sent`,
        c.failed ? ` · ${c.failed.toLocaleString()} failed` : '',
        c.started_at ? ` · ${fmtDateTime(c.started_at)}` : ''),
      c.last_error && c.status !== 'done' ? h('p', { class: 'muted', style: { fontSize: '13px' } }, `Provider said: ${c.last_error}`) : null,
      c.resumable && c.remaining && editable ? h('div', { class: 'actions' },
        actionBtn(`Continue sending (${c.remaining.toLocaleString()} left)`, 'pri', async () => {
          const r = await api('/admin/email/resume', { method: 'POST' });
          toast(`Sending to the remaining ${r.remaining.toLocaleString()} users…`);
          load();
        }),
        h('span', { class: 'muted' }, c.status === 'paused' ? 'Only people who haven’t got it yet. If the provider is still refusing, wait an hour or so first.'
          : 'Only people who haven’t got it yet. This also starts by itself within a minute.')) : null,
      ['interrupted', 'stopped'].includes(c.status) && !c.resumable ? h('p', { class: 'muted', style: { fontSize: '13px' } },
        'This email was sent before the server recorded who got it, so it can’t continue without emailing everyone again.') : null,
    ].filter(Boolean)) : null;
    const field = (name, el) => h('label', { style: { display: 'grid', gap: '4px' } }, h('small', { class: 'muted' }, name), el);

    clear(card).append(...[
      h('div', { class: 'card-head' }, h('h2', { class: 'dsp' }, 'Send an email'),
        h('span', { class: 'muted' }, 'To every user with an email address who hasn’t unsubscribed')),
      !st.configured ? h('p', { class: 'muted', style: { marginTop: '10px' } },
        'Email isn’t set up on the server yet: add SMTP_HOST, SMTP_USER, SMTP_PASSWORD and EMAIL_FROM to the server’s .env.') : null,
      editable ? h('div', { style: { display: 'grid', gap: '10px', marginTop: '10px', maxWidth: '640px' } },
        field('Subject', subject), field('Message (a blank line starts a new paragraph)', body),
        h('div', { style: { display: 'grid', gridTemplateColumns: '180px 1fr', gap: '10px' } }, field('Button text', button), field('Button link', url)),
        h('div', { class: 'actions' }, test, send,
          st.next_send_in > 0 ? h('span', { class: 'muted' }, `Next one possible in ${Math.ceil(st.next_send_in / 3600)} h`)
            : !st.users ? h('span', { class: 'muted' }, 'No users with an email address yet') : null))
        : h('p', { class: 'muted' }, `${st.users.toLocaleString()} users can get emails. Your role can’t send.`),
      status,
      h('p', { class: 'muted', style: { marginTop: '10px', fontSize: '13px' } },
        'One email to everyone per day at most. Every email has an unsubscribe link.',
        st.apple_relay_skipped ? ` ${st.apple_relay_skipped.toLocaleString()} Sign in with Apple “Hide My Email” addresses are skipped until the sending domain is registered with Apple.` : ''),
    ].filter(Boolean));
  };
  load();
  return card;
}

export function render(main) {
  main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', { class: 'dsp' }, 'Settings'),
    h('p', { class: 'muted' }, `Signed in as ${auth.me.email} (${auth.me.role})`))),
  pushCard(), emailCard(), settingsCard(), plansCard(), auth.can('admins:manage') ? adminsCard() : null);
}
