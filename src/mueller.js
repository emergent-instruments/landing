export const proposals = new Map([
  ['/mueller/brief-87d53b69a3', 'team'],
  ['/mueller/invitation-f62c040e95', 'invite'],
]);

const team = [
  ['Why visit homes?', 'A signup tells us someone was curious. Watching a neighbor turn meeting notes into a client update shows us where they copy information between tools, what they check by hand and what they’d trust an agent to repeat. I want to learn which of those steps belong in a Ready Room playbook.'],
  ['What would it cost?', 'Start with 500 doors across a few blocks and time slots. At 20 doors an hour, that’s 25 person-hours at the door. Allow roughly $150 for cards and supplies, plus scheduling, travel and consultant pay. If six people book and five attend, we’ll need five paid consulting hours plus any agreed prep and follow-up. These are planning assumptions.'],
  ['Who does the work?', 'I’ll coordinate routes, scheduling and follow-up with a small group I invite personally. I’m proposing cash pay for consulting and Ready Room equity for participation. We’ll settle rates, equity terms and the total budget before anyone starts. The existing team has no shifts or client commitments.'],
  ['What would justify expanding?', 'I’d look for at least five completed sessions, three people still using what we built a week later and one task that came up independently in multiple households. If bookings are thin, revisit the offer. If the work doesn’t stick, improve the sessions before adding blocks.'],
  ['What comes back to us?', 'I’ll share anonymous counts from knocks through repeat use, cost per completed session and examples of what people tried. With permission, we’ll check in after 7 and 30 days and count Ready Room reuse separately. We’ll keep client materials out of the report.'],
  ['How far could this go?', 'A second phase could reach 3,500 distinct doors, roughly half of Mueller’s homes. That would take about 175 person-hours of canvassing alone. Apartment access may limit coverage, and people who answer the door won’t represent the whole neighborhood.'],
];

const invite = [
  ['Walk a few blocks with me', 'I’d like to start with a two-hour walk together in Mueller, Austin. We’ll introduce ourselves, ask how people use AI at work and offer a card if they’re interested. We’ll skip posted doors and restricted buildings, and move on immediately if someone declines.'],
  ['Help one neighbor at a time', 'Then take a one-hour appointment in person or by video. Ask them to show you a recurring task using a made-up example. Try a solution together and let them repeat it on their own. They keep control of their accounts. We never need passwords or confidential files.'],
  ['Use the tool that fits', 'You might help a project manager turn meeting notes into a draft update in Claude, or build a reusable playbook in Ready Room. It’s fine if their existing tools do the whole job. Nobody has to sign up or buy anything.'],
  ['What I’m proposing in return', 'I’d pay you for the consulting sessions, even though residents attend free. I’m also proposing equity in Ready Room for participating in the pilot, including the door-to-door work. The cash offer covers consulting only. There’s no sales quota or referral requirement.'],
  ['Before you commit', 'We’ll agree in writing on the consulting rate, paid preparation and follow-up, payment timing, canvassing commitment, and the amount and vesting of any equity. Those details are open. Expressing interest doesn’t commit you or grant equity.'],
  ['What I’d like to hear', 'Tell me when you could walk with me, which tools you’re comfortable teaching and one repetitive task you’ve made easier. We can talk through a first session and compensation together before scheduling anything.'],
];

const handout = `
<figure>
  <div class="faces" data-card-theme="dark">
    <article class="front">
      <div class="row"><span class="brand-lockup">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" > <circle cx="12" cy="4" r="1.75" /> <path d="M12 5.75v14.5M9.25 8h5.5M3.25 15.35v-1.6L12 20.25l8.75-6.5v1.6" /> </svg>
      <span class="brand-lockup-name">Ready Room</span>
      <span class="brand-lockup-by">
        <span class="brand-lockup-lead">
          <span class="brand-lockup-word">by</span> <span>Emergent</span>
        </span>
        <span>Instruments</span>
      </span>
    </span><small>Mueller · Austin</small></div>
      <h2>What could AI take<br>off your plate?</h2>
      <p>Bring one task you repeat at work. Spend a free hour with us making it easier.</p>
      <svg viewBox="0 0 440 84" aria-hidden="true" fill="none" stroke="#0f1c33" stroke-width="1.7" stroke-linejoin="round">
        <defs>
          <g id="house"><path fill="var(--wall)" d="M0 80V32L30 8l30 24v48Z"/><path d="M-4 35 30 8l34 27M0 50h60M6 80V57h14v23m8-22h24v14H28zM40 58v14M14 32h32v11H14zM30 32v11"/><path fill="var(--ion)" d="M9 80V60h8v20"/></g>
          <g id="tree"><path fill="var(--tint)" d="M0 62C-25 62-12 20 0 20S25 62 0 62Z"/><path d="M0 80V41m0 15-7-8m7 3 6-7"/></g>
          <g id="flat"><path fill="var(--tint)" d="M0 80V18h68v62Z"/><path d="M-3 18h74M-2 49h72M7 26h54v14H7ZM20 26v14m14-14v14m14-14v14M8 80V56h32v24m-32-9h32M47 80V56h13v24"/></g>
        </defs>
        <circle cx="352" cy="26" r="21" fill="#ebc883" stroke="none"/>
        <use href="#flat" x="4"/><use href="#house" x="83"/><use href="#tree" x="74"/><use href="#flat" x="174"/><use href="#house" x="252"/><use href="#tree" x="158"/><use href="#tree" x="317"/><use href="#house" x="367"/><path d="M0 80h440"/>
      </svg>
      <div class="strip">Free AI office hours <span>Emergent Instruments</span></div>
    </article>
    <article class="back">
      <small>One hour · In person or online</small>
      <h2>Bring a real example.</h2>
      <p>Turn notes into a follow-up email or build a weekly report. Use sample data and try ChatGPT, Claude, Gemini, Ready Room or a tool you choose.</p>
      <div class="request"><img width="96" height="96" src="/_site/mueller-request.svg" alt="Scan to email Emergent Instruments">
      <div><a href="mailto:support@emergentinstruments.com?subject=Mueller%20AI%20session">Request a free session ↗</a><br>support@emergentinstruments.com</div></div>
      <p class="why">We build Ready Room and want to learn how you work. No purchase or signup required.</p>
    </article>
  </div>
  <figcaption><button id="card-theme" aria-label="Dark card" aria-pressed="true">Light card</button><button id="flip">View back ↻</button><button onclick="window.print()">Print both sides</button></figcaption>
</figure>`;

export function proposalPage(audience) {
  const internal = audience === 'team';
  const label = internal ? 'Team brief' : 'Personal invitation';
  const title = internal ? 'Mueller AI office hours' : 'Join me in Mueller';
  const action = internal ? 'Send feedback' : 'Talk to Sean';
  const email = 'mailto:support@emergentinstruments.com?subject=' + encodeURIComponent('For Sean · Mueller · ' + label);
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<title>${title} · ${label} · Emergent Instruments</title>
<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/_site/mueller.css">
<script src="/_site/theme.js"></script></head>
<body><div class="wrap">
<header class="row"><a href="/"><img width="34" height="34" src="/favicon.svg" alt="">Emergent Instruments</a>
<button class="header-icon" data-theme-toggle aria-label="Dark mode"><span class="when-on">☀</span><span class="when-off">☾</span></button></header>
<main><section class="hero"><div>
<small>${label} &nbsp; / &nbsp; Austin, TX</small><h1>${title}</h1>
<p>${internal ? 'I’d like to offer Mueller residents a free hour of hands-on AI help. We’ll see which everyday tasks people want to repeat in Ready Room and which they can already handle with the tools they have.' : 'I’m inviting a few people I know to knock on doors with me and help neighbors use AI at work. I’m proposing paid consulting sessions plus equity in Ready Room.'}</p>
<p class="note">${internal ? 'I’m sharing the plan for feedback. Nobody on the existing team needs to knock on doors or run sessions.' : 'The first step is a conversation about the work, your availability and what fair compensation looks like.'}</p>
<a class="cta" href="${internal ? '#plan' : email}">${internal ? 'Read the plan ↓' : 'Talk to Sean ↗'}</a>
</div>${handout}</section>
<section id="plan"><small>${internal ? 'Pilot proposal' : 'Your role'}</small>
<h2>${internal ? 'Start with 500 doors' : 'A walk and a working session'}</h2>
${(internal ? team : invite).map(([heading, copy]) => `<div class="detail"><h3>${heading}</h3><p>${copy}</p></div>`).join('')}
</section>
<section class="closing"><small>At the door</small>
<blockquote>“Hi, we’re with Emergent Instruments. We make Ready Room, a tool for repeating tasks with AI. We’re offering Mueller neighbors a free hour of help. How do you use AI at work?”</blockquote>
</section></main>
<footer class="row"><div>Sean Hart<br><span>Founder, Emergent Instruments</span></div><a class="cta" href="${email}">${action} ↗</a></footer>
</div>
<script>
const theme = document.querySelector('#card-theme');
const faces = document.querySelector('.faces');
theme.onclick = () => {
  const dark = faces.dataset.cardTheme === 'light';
  faces.dataset.cardTheme = dark ? 'dark' : 'light';
  theme.setAttribute('aria-pressed', String(dark));
  theme.textContent = dark ? 'Light card' : 'Dark card';
};
const flip = document.querySelector('#flip');
flip.onclick = () => {
  const back = faces.classList.toggle('reverse');
  flip.textContent = back ? 'View front ↻' : 'View back ↻';
};
</script></body></html>`;
}
