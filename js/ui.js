export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const fmtMoney = n => (n === null || n === undefined || n === '') ? '—' : 'रु ' + Number(n).toLocaleString('en-IN');

export const todayISO = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const daysAgoISO = n => { const d = new Date(); d.setDate(d.getDate() - n); return todayISO(d); };

export const fmtDateTime = iso => {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
};

export function toast(msg, kind = '') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

export function options(list, selected) {
  return list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(selected ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('');
}

// Generic form dialog. fields: [{key,label,type,options,help,required}]
export function formDialog(title, fields, values = {}) {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg';
    dlg.innerHTML = `<form method="dialog">
      <h3>${esc(title)}</h3>
      ${fields.map(f => {
        const v = values[f.key];
        let input;
        if (f.type === 'textarea') input = `<textarea name="${f.key}" rows="${f.rows || 3}">${esc(v)}</textarea>`;
        else if (f.type === 'select') input = `<select name="${f.key}">${options(typeof f.options === 'function' ? f.options() : f.options, v)}</select>`;
        else if (f.type === 'checkbox') input = `<label class="chk"><input type="checkbox" name="${f.key}" ${v !== false ? 'checked' : ''}> ${esc(f.checkLabel || 'Yes')}</label>`;
        else input = `<input name="${f.key}" type="${f.type || 'text'}" value="${esc(v)}" ${f.required ? 'required' : ''} ${f.type === 'number' ? 'step="any"' : ''}>`;
        return `<label class="fld"><span>${esc(f.label)}</span>${input}${f.help ? `<small>${esc(f.help)}</small>` : ''}</label>`;
      }).join('')}
      <div class="row end">
        <button type="button" class="btn ghost" data-act="cancel">Cancel</button>
        <button type="submit" class="btn primary">Save</button>
      </div></form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    dlg.querySelector('[data-act=cancel]').onclick = () => { dlg.close(); dlg.remove(); resolve(null); };
    form.onsubmit = e => {
      e.preventDefault();
      const out = { ...values };
      for (const f of fields) {
        const el = form.elements[f.key];
        if (f.type === 'checkbox') out[f.key] = el.checked;
        else if (f.type === 'number') out[f.key] = el.value === '' ? null : Number(el.value);
        else out[f.key] = el.value.trim() === '' ? null : el.value.trim();
      }
      dlg.close(); dlg.remove(); resolve(out);
    };
    dlg.addEventListener('cancel', () => { dlg.remove(); resolve(null); });
    dlg.showModal();
  });
}

export function infoDialog(title, html) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dlg wide';
  dlg.innerHTML = `<h3>${esc(title)}</h3><div class="dlg-body">${html}</div><div class="row end"><button class="btn primary">Close</button></div>`;
  document.body.appendChild(dlg);
  dlg.querySelector('button').onclick = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('cancel', () => dlg.remove());
  dlg.showModal();
}
