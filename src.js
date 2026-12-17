import { createClient } from '@supabase/supabase-js';
import './style.css';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const app = document.querySelector('#app');
let session = null, channel = null, poll = null, partner = null, mode = 'idle';
let messages = [], visitorId = localStorage.getItem('ochena_visitor') || crypto.randomUUID();
localStorage.setItem('ochena_visitor', visitorId);

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function shell() {
  app.innerHTML = `
  <main class="wrap">
    <header><a class="brand" href="#">◈ <span>UNNAMED</span></a><div class="top-right"><i></i> Anonymous · Global</div></header>
    <section id="home" class="hero">
      <div class="eyebrow"><span class="pulse"></span> A WORLD OF CONVERSATIONS</div>
      <h1>Meet strangers.<br><em>Share stories.</em></h1>
      <p class="intro">A small hello can take you somewhere unexpected.<br>Talk to someone new, anywhere in the world.</p>
      <div class="features"><span>✦ No account</span><span>✦ Text only</span><span>✦ Worldwide</span></div>
      <button id="start" class="primary">Find someone to talk to <b>↗</b></button>
      <p class="fine">Please be kind. Never share passwords, financial details or private information.</p>
      <div class="bottom-note"><span>01 / OPEN CONVERSATIONS</span><span>JUST TWO STRANGERS, ONE CHAT.</span></div>
    </section>
    <section id="chat" class="chat hidden">
      <div class="chat-head"><div class="avatar">✳</div><div class="person"><strong id="partner-name">A stranger</strong><small id="chat-status">Finding someone…</small></div><button id="end" class="quiet">End chat</button></div>
      <div id="feed" class="feed"><div class="system-msg">Keep it friendly. You are chatting anonymously.</div></div>
      <div class="composer"><input id="message" maxlength="1000" placeholder="Write a message…" autocomplete="off"><button id="send" aria-label="Send message">↑</button></div>
      <div class="chat-actions"><button id="next" class="next">↻ Next stranger</button><button id="report" class="report">⚑ Report & leave</button></div>
    </section>
    <footer><span>ANONYMOUS CHAT · EARLY ACCESS</span><span><a href="#" id="safety">Safety</a> · <a href="#" id="privacy">Privacy</a></span></footer>
  </main>
  <div id="notice" class="notice" role="status"></div>
  <dialog id="info"><form method="dialog"><button class="close">×</button><h2 id="info-title">Safety first</h2><p id="info-body"></p><button class="primary small">Got it</button></form></dialog>`;
  document.querySelector('#start').onclick = startChat;
  document.querySelector('#send').onclick = sendMessage;
  document.querySelector('#message').onkeydown = e => { if(e.key==='Enter') sendMessage(); };
  document.querySelector('#next').onclick = () => { leaveChat(); startChat(); };
  document.querySelector('#end').onclick = leaveChat;
  document.querySelector('#report').onclick = reportAndLeave;
  document.querySelector('#safety').onclick = e => { e.preventDefault(); info('Safety first','Do not share your address, passwords, payment details or other sensitive information. Leave and report anyone who threatens, harasses or pressures you.'); };
  document.querySelector('#privacy').onclick = e => { e.preventDefault(); info('Privacy','This prototype stores a random browser identifier. When connected to a backend, limited technical data may be processed to operate the service and prevent abuse. Publish a complete privacy policy before launch.'); };
}
function info(title, body) {
  document.querySelector('#info-title').textContent = title;
  document.querySelector('#info-body').textContent = body;
  document.querySelector('#info').showModal();
}
function notice(text) {
  const n = document.querySelector('#notice'); n.textContent = text; n.classList.add('show');
  setTimeout(() => n.classList.remove('show'), 3500);
}
function showChat(status) {
  document.querySelector('#home').classList.add('hidden');
  document.querySelector('#chat').classList.remove('hidden');
  document.querySelector('#chat-status').textContent = status;
}
function addMessage(text, mine=false) {
  const feed = document.querySelector('#feed');
  const el = document.createElement('div'); el.className = `bubble ${mine?'mine':'theirs'}`;
  el.textContent = text; feed.appendChild(el); feed.scrollTop = feed.scrollHeight;
}
async function startChat() {
  if (!supabase) {
    showChat('Preview mode · backend not connected');
    document.querySelector('#partner-name').textContent = 'Preview stranger';
    document.querySelector('#feed').innerHTML = '<div class="system-msg">This is a visual preview. Connect Supabase to match and message real people.</div>';
    addMessage('Hi! This is a preview conversation.', false);
    mode = 'preview'; return;
  }
  mode = 'searching'; messages = []; partner = null;
  showChat('Looking for someone…');
  document.querySelector('#partner-name').textContent = 'Finding a stranger';
  document.querySelector('#feed').innerHTML = '<div class="system-msg">Searching worldwide for someone available…</div>';
  document.querySelector('#start').disabled = true;
  try {
    const { data, error } = await supabase.rpc('join_random_chat', { p_visitor_id: visitorId });
    if (error) throw error;
    if (!data?.room_id) throw new Error('No room returned');
    session = data;
    if (data.matched) {
      partner = data.partner_id;
      document.querySelector('#partner-name').textContent = 'Anonymous stranger';
      document.querySelector('#chat-status').textContent = 'Connected · say hello';
    } else {
      document.querySelector('#chat-status').textContent = 'Waiting for a match…';
    }
    subscribeRoom(data.room_id);
    poll = setInterval(checkMatch, 2500);
  } catch (e) {
    notice('Could not connect. Check the backend setup.');
    console.error(e); leaveChat();
  }
}
async function checkMatch() {
  if (!session || mode !== 'searching') return;
  const { data, error } = await supabase.rpc('check_chat_match', { p_room_id: session.room_id, p_visitor_id: visitorId });
  if (error) { console.error(error); return; }
  if (data?.matched) {
    partner = data.partner_id; mode = 'connected';
    document.querySelector('#partner-name').textContent = 'Anonymous stranger';
    document.querySelector('#chat-status').textContent = 'Connected · say hello';
    document.querySelector('#feed').querySelector('.system-msg')?.remove();
  }
}
function subscribeRoom(roomId) {
  channel = supabase.channel(`room-${roomId}`)
    .on('postgres_changes', { event:'INSERT', schema:'public', table:'chat_messages', filter:`room_id=eq.${roomId}` }, payload => {
      const m = payload.new;
      if (m.sender_id !== visitorId) addMessage(m.body, false);
    }).subscribe();
}
async function sendMessage() {
  const input = document.querySelector('#message'), body = input.value.trim();
  if (!body) return;
  if (mode === 'preview') { addMessage(body, true); input.value=''; setTimeout(()=>addMessage('Connect the backend to chat with real people.', false), 500); return; }
  if (!session || mode !== 'connected') { notice('Wait until you are connected to a stranger.'); return; }
  if (body.length > 1000) return;
  const { error } = await supabase.from('chat_messages').insert({ room_id: session.room_id, sender_id: visitorId, body });
  if (error) { notice('Message could not be sent.'); return; }
  addMessage(body, true); input.value='';
}
async function leaveChat() {
  clearInterval(poll); poll = null;
  if (channel) { await supabase?.removeChannel(channel); channel = null; }
  if (session && supabase) await supabase.rpc('leave_random_chat', { p_room_id: session.room_id, p_visitor_id: visitorId });
  session = null; partner = null; mode = 'idle';
  document.querySelector('#chat').classList.add('hidden');
  document.querySelector('#home').classList.remove('hidden');
  document.querySelector('#start').disabled = false;
}
async function reportAndLeave() {
  if (session && supabase) {
    const reason = prompt('Briefly describe the issue (do not include private information):');
    if (reason) await supabase.from('chat_reports').insert({ room_id: session.room_id, reporter_id: visitorId, reason: reason.slice(0,500) });
  }
  notice('You left the conversation. Thank you for helping keep the community safe.');
  leaveChat();
}
shell();
