const board = document.querySelector('#interview-board');
const message = document.querySelector('#board-message');
const statusText = document.querySelector('#board-status');
const summary = document.querySelector('#board-summary');
let previous = '';

function groupTicket({ group_number, number }) {
  const item = document.createElement('li');
  const active = number !== null;
  item.className = active ? 'ticket calling' : 'ticket';
  const heading = document.createElement('div');
  heading.className = 'ticket-heading';
  const group = document.createElement('h2');
  group.textContent = `${group_number} 组`;
  const status = document.createElement('span');
  status.className = 'call-status';
  status.textContent = active ? '正在叫号' : '等待叫号';
  heading.append(group, status);

  const readout = document.createElement('div');
  readout.className = 'readout';
  if (active) {
    const digits = document.createElement('strong');
    digits.textContent = number;
    const unit = document.createElement('span');
    unit.className = 'unit';
    unit.textContent = '号';
    readout.append(digits, ' ', unit);
  } else {
    readout.textContent = '—';
    readout.setAttribute('aria-hidden', 'true');
  }
  item.append(heading, readout);
  return item;
}

async function updateBoard() {
  try {
    const response = await fetch('/api/interviews/board', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const groups = await response.json();
    const signature = JSON.stringify(groups);
    if (signature !== previous) {
      board.replaceChildren(...groups.map(groupTicket));
      message.hidden = groups.length > 0;
      statusText.textContent = groups.length ? '' : '暂无面试组';
      const active = groups.filter(group => group.number !== null).length;
      summary.textContent = groups.length ? `${groups.length} 个面试组 · ${active} 组正在叫号` : '';
      previous = signature;
    }
  } catch {
    board.replaceChildren();
    previous = '';
    summary.textContent = '';
    message.hidden = false;
    statusText.textContent = '暂时无法获取叫号，正在重试。';
  } finally {
    setTimeout(updateBoard, 2500);
  }
}

updateBoard();
