const manageUrl = '/api/interviews/manage';
const groups = document.querySelector('#interview-group');
const groupForm = document.querySelector('#group-form');
const searchForm = document.querySelector('#interview-search');
const searchResults = document.querySelector('#interview-search-results');
const searchStatus = document.querySelector('#interview-search-status');
const queue = document.querySelector('#interview-queue');
const callButton = document.querySelector('#call-next');
const ticketNumber = document.querySelector('#ticket-number');
const calledName = document.querySelector('#called-name');
const nextTicket = document.querySelector('#next-ticket');
const queueEmpty = document.querySelector('#queue-empty');
const queueCount = document.querySelector('#queue-count');
const statusText = document.querySelector('#interview-status');
const syncText = document.querySelector('#interview-sync');
const cycleLabel = document.querySelector('#interview-cycle');
let state;
let busy = false;
let stale = true;
let refreshVersion = 0;
let nextNumber;

async function request(url, options) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  if (response.status === 401) {
    window.location.href = '/html/admin-login.html';
    throw new Error('请先登录');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(typeof error.detail === 'string' ? error.detail : '请求失败，请重试');
  }
  return response.json();
}

function selectedGroup() {
  return Number(groups.value);
}

function updateControls() {
  groups.disabled = busy || !state?.groups.length;
  groupForm.querySelector('button').disabled = busy || stale;
  searchForm.querySelector('button').disabled = busy || stale || !selectedGroup();
  callButton.disabled = busy || stale || !nextNumber;
  for (const button of document.querySelectorAll('#interview-queue button, #interview-search-results button')) {
    button.disabled = busy || stale || !selectedGroup();
  }
}

function addAction(container, label, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', handler);
  container.append(button);
}

function renderQueue() {
  const entries = state.entries.filter(entry => entry.group_number === selectedGroup());
  const called = entries.find(entry => entry.status === 'called');
  const next = entries.find(entry => entry.status === 'waiting' && entry.available);
  const labels = { waiting: '候场', called: '已叫号', passed: '过号', completed: '已完成' };
  nextNumber = called ? null : next?.number;
  ticketNumber.textContent = called?.number ?? '—';
  calledName.textContent = called?.name ?? (selectedGroup() ? `${selectedGroup()} 组 · 暂无叫号` : '添加面试组后即可签到发号');
  nextTicket.textContent = next ? `下一位　${next.number} 号` : '下一位　—';
  queueCount.textContent = `${entries.filter(entry => entry.status === 'waiting').length} 人候场`;
  queueEmpty.hidden = entries.length > 0;
  queueEmpty.textContent = selectedGroup() ? '本组暂无签到记录' : '请先添加面试组';
  queue.replaceChildren(...entries.map(entry => {
    const item = document.createElement('li');
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const label = entry.status === 'waiting' && !entry.available ? '其他组已叫号' : labels[entry.status];
    const ticket = document.createElement('span');
    ticket.className = 'ticket';
    ticket.textContent = `${entry.number} 号`;
    const person = document.createElement('span');
    person.className = 'person';
    const studentId = document.createElement('small');
    studentId.textContent = entry.studentId;
    person.append(entry.name, studentId);
    const status = document.createElement('span');
    status.className = 'state';
    status.dataset.status = entry.status;
    status.textContent = label;
    item.append(ticket, person, status);
    const url = `${manageUrl}/entries/${entry.number}`;
    if (entry.status === 'called') {
      addAction(actions, '标记过号', () => mutate(`${url}/pass`, 'POST', null, '已标记过号'));
      addAction(actions, '完成面试', () => mutate(`${url}/complete`, 'POST', null, '已完成面试'));
    }
    if (entry.status === 'passed') {
      addAction(actions, '重新排队', () => mutate(`${url}/requeue`, 'POST', null, '已排到本组队尾'));
    }
    if (actions.childElementCount) item.append(actions);
    return item;
  }));
  updateControls();
}

async function refresh(preferredGroup) {
  const version = ++refreshVersion;
  try {
    const data = await request(manageUrl);
    if (version !== refreshVersion) return;
    const previousGroup = preferredGroup ?? selectedGroup();
    const cycleChanged = state && state.cycle !== data.cycle;
    const changed = JSON.stringify(state) !== JSON.stringify(data);
    stale = false;
    syncText.textContent = '';
    if (changed || preferredGroup) {
      state = data;
      cycleLabel.textContent = `${data.cycle} 招新`;
      groups.replaceChildren(...data.groups.map(number => new Option(`${number} 组`, number)));
      if (!data.groups.length) groups.add(new Option('暂无面试组', ''));
      if (!cycleChanged && data.groups.includes(previousGroup)) groups.value = previousGroup;
      if (cycleChanged) searchResults.replaceChildren();
      renderQueue();
    }
  } catch (error) {
    if (version !== refreshVersion) return;
    stale = true;
    syncText.textContent = `队列同步失败。${error.message}`;
  }
  updateControls();
}

async function mutate(url, method, body, message, preferredGroup) {
  if (busy || stale) return;
  busy = true;
  refreshVersion += 1;
  updateControls();
  try {
    const result = await request(url, {
      method,
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    statusText.textContent = typeof message === 'function' ? message(result) : message;
  } catch (error) {
    statusText.textContent = error.message;
  } finally {
    await refresh(preferredGroup);
    busy = false;
    updateControls();
  }
}

groupForm.addEventListener('submit', event => {
  event.preventDefault();
  const number = Number(document.querySelector('#group-number').value);
  mutate(`${manageUrl}/groups/${number}`, 'PUT', null, `已选择 ${number} 组`, number);
});
groups.addEventListener('change', renderQueue);
callButton.addEventListener('click', () => {
  mutate(`${manageUrl}/groups/${selectedGroup()}/call`, 'POST', { number: nextNumber }, `已叫 ${nextNumber} 号`);
});

let searchVersion = 0;
searchForm.addEventListener('submit', async event => {
  event.preventDefault();
  const search = document.querySelector('#interview-search-term').value.trim();
  if (!search) return;
  const version = ++searchVersion;
  searchResults.replaceChildren();
  searchStatus.textContent = '正在搜索…';
  try {
    const params = new URLSearchParams({ search, limit: '20' });
    const data = await request(`/api/membership-applications?${params}`);
    if (version !== searchVersion) return;
    searchResults.replaceChildren(...data.membership_applications.map(application => {
      const item = document.createElement('li');
      item.textContent = `${application.name} · ${application.studentId}`;
      addAction(item, '签到发号', () => {
        const group = selectedGroup();
        mutate(`${manageUrl}/groups/${group}/check-in`, 'POST', { application_id: application.id },
          ({ number }) => `${application.name}在 ${group} 组的候场号码为 ${number} 号`);
      });
      return item;
    }));
    searchStatus.textContent = data.pagination.count > 20 ? '只显示前 20 条，请输入完整学号缩小范围。'
      : data.pagination.count ? '' : '未找到匹配的入会申请';
  } catch (error) {
    if (version === searchVersion) searchStatus.textContent = error.message;
  }
  updateControls();
});

async function poll() {
  if (!busy) await refresh();
  setTimeout(poll, 2500);
}

poll();
