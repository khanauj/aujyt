/*
 Simple client script to:
 - connect to Socket.io
 - join a room
 - synchronize YouTube player events (play, pause, seek, load)
 - send/receive chat messages
*/

const socket = (typeof window !== 'undefined' && window.SOCKET_SERVER_URL && window.SOCKET_SERVER_URL.trim())
  ? io(window.SOCKET_SERVER_URL, { transports: ['websocket', 'polling'] })
  : io();

let player;
let currentRoom = null;
let localChange = false; // to avoid echoing events
let joinedOnce = false;

// Toast helper
function toast(title, message = '', type = 'success', timeout = 2500){
  const host = document.getElementById('toasts');
  if(!host) return alert(title + (message? ('\n'+message):''));
  const el = document.createElement('div');
  el.className = 'toast ' + (type || '');
  el.innerHTML = `<div class="content"><div class="title">${escapeHtml(title)}</div>${message? `<div class="msg">${escapeHtml(message)}</div>`:''}</div>`;
  host.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(-6px)'; }, timeout);
  setTimeout(() => { el.remove(); }, timeout + 300);
}

// Utility: parse YouTube ID from url or id
function extractYouTubeID(input){
  if(!input) return '';
  input = input.trim();
  // If it's full URL
  const urlMatch = input.match(/(?:v=|youtu\.be\/|youtube.com\/embed\/)([A-Za-z0-9_-]{10,})/);
  if(urlMatch) return urlMatch[1];
  // bare id?
  if(input.length >= 10) return input;
  return '';
}

// YouTube API ready
function onYouTubeIframeAPIReady(){
  player = new YT.Player('player', {
    height: '420',
    width: '100%',
    videoId: '',
    playerVars: { rel:0, modestbranding:1 },
    events: {
      'onStateChange': onPlayerStateChange
    }
  });
}

// Sidebar tab switching
function setupTabs(){
  const buttons = Array.from(document.querySelectorAll('.tab-btn'));
  const panes = Array.from(document.querySelectorAll('[data-pane]'));
  if(!buttons.length) return;
  const show = (target) => {
    buttons.forEach(b => b.classList.toggle('active', b.dataset.target === target));
    panes.forEach(p => p.classList.toggle('pane-hidden', p.dataset.pane !== target));
  };
  buttons.forEach(btn => btn.addEventListener('click', () => show(btn.dataset.target)));
  // default state
  show('participants');
}

// Floating join CTA
function setupFloatingJoin(){
  const cta = document.getElementById('floatingJoin');
  const roomEl = document.getElementById('room');
  const joinBtn = document.getElementById('joinBtn');
  if(!cta || !roomEl || !joinBtn) return;
  const update = () => { cta.style.display = currentRoom ? 'none' : 'inline-flex'; };
  update();
  cta.addEventListener('click', () => {
    // bring user to join controls
    document.querySelector('header')?.scrollIntoView({behavior:'smooth', block:'start'});
    roomEl.focus();
    // quick highlight
    const rc = document.querySelector('.room-controls');
    if(rc){
      rc.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.35)';
      setTimeout(()=> rc.style.boxShadow = '', 600);
    }
  });
  // expose updater for later
  window.__updateJoinCTA = update;
}

function onPlayerStateChange(event){
  if(!currentRoom) return;
  if(localChange){
    // this event was triggered by a remote update we just applied locally
    localChange = false;
    return;
  }
  const state = event.data;
  if(state === YT.PlayerState.PLAYING){
    socket.emit('video-event', { type: 'play', time: player.getCurrentTime() });
  } else if(state === YT.PlayerState.PAUSED){
    socket.emit('video-event', { type: 'pause', time: player.getCurrentTime() });
  }
}

// handle remote video events
socket.on('video-event', (data) => {
  if(!player) return;
  localChange = true;
  if(data.type === 'play'){
    player.seekTo(data.time || 0, true);
    player.playVideo();
  } else if(data.type === 'pause'){
    player.seekTo(data.time || 0, true);
    player.pauseVideo();
  } else if(data.type === 'seek'){
    player.seekTo(data.time || 0, true);
  } else if(data.type === 'load'){
    player.loadVideoById(data.videoId, data.time || 0);
  }
});

// participants list
socket.on('participants', (list) => {
  const ul = document.getElementById('participantsList');
  ul.innerHTML = '';
  list.forEach(p => {
    const li = document.createElement('li');
    li.textContent = p.name + (p.id === socket.id ? ' (you)' : '');
    ul.appendChild(li);
  });
});

// user joined / left notifications (basic)
socket.on('user-joined', ({name}) => {
  addSystemMessage(name + ' joined the room');
  toast('User joined', name + ' is here 🎉', 'success');
});
socket.on('user-left', ({name}) => {
  addSystemMessage(name + ' left the room');
  toast('User left', name + ' has left', 'warn');
});

// chat handling
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if(!text || !currentRoom) return;
  socket.emit('chat-message', { text });
  chatInput.value = '';
});

socket.on('chat-message', (m) => {
  addChatMessage(m.name, m.text);
});

function addChatMessage(name, text){
  const box = document.getElementById('messages');
  const div = document.createElement('div');
  div.className = 'msg';
  div.innerHTML = '<strong>'+escapeHtml(name)+':</strong> '+escapeHtml(text);
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function addSystemMessage(text){
  const box = document.getElementById('messages');
  const div = document.createElement('div');
  div.className = 'msg';
  div.style.opacity = 0.8;
  div.innerHTML = '<em>'+escapeHtml(text)+'</em>';
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function escapeHtml(s){ return s.replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c])); }

// Room join flow
document.getElementById('joinBtn').addEventListener('click', () => {
  const room = document.getElementById('room').value.trim();
  const name = document.getElementById('name').value.trim() || 'Anonymous';
  const videoInput = document.getElementById('videoUrl').value.trim();
  if(!room){
    toast('Missing room', 'Please enter a room id', 'error');
    return;
  }
  currentRoom = room;
  socket.emit('join-room', { roomId: room, name });
  addSystemMessage('You joined room: ' + room);
  toast('Joined room', room, 'success');
  joinedOnce = true;
  if(window.__updateJoinCTA) window.__updateJoinCTA();
  // if there's a video input, load it and notify
  const vid = extractYouTubeID(videoInput);
  if(vid){
    player.loadVideoById(vid, 0);
    socket.emit('video-event', { type:'load', videoId: vid, time: 0 });
  }
});

// control buttons (local triggers which will emit events)
document.getElementById('playBtn').addEventListener('click', () => {
  if(!player) return;
  player.playVideo();
  socket.emit('video-event', { type: 'play', time: player.getCurrentTime() });
});
document.getElementById('pauseBtn').addEventListener('click', () => {
  if(!player) return;
  player.pauseVideo();
  socket.emit('video-event', { type: 'pause', time: player.getCurrentTime() });
});
document.getElementById('seekBtn').addEventListener('click', () => {
  if(!player) return;
  const t = player.getCurrentTime() + 10;
  player.seekTo(t, true);
  socket.emit('video-event', { type: 'seek', time: t });
});
document.getElementById('loadBtn').addEventListener('click', () => {
  const videoInput = document.getElementById('videoUrl').value.trim();
  const vid = extractYouTubeID(videoInput);
  if(!vid) { toast('Invalid video', 'Enter a valid YouTube URL or ID', 'error'); return; }
  player.loadVideoById(vid, 0);
  socket.emit('video-event', { type:'load', videoId: vid, time: 0 });
  toast('Video loaded', 'Synced to everyone in room', 'success');
});

// Initialize UI helpers after DOM ready
window.addEventListener('DOMContentLoaded', () => {
  setupTabs();
  setupFloatingJoin();
});
