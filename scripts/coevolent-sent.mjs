// Extend the pinned product workbench through its own outreach activity API.
// Corrections append a draft event so the prior delivery history stays intact.
export function withSentControls(source) {
  const replacements = [
    [
      'const [search, setSearch]',
      'const [hideSent,setHideSent] = useState(false);\n const [savingMark,setSavingMark] = useState(null);\n const [saveError,setSaveError] = useState("");\n const [search, setSearch]',
    ],
    [
      'const rows = useMemo',
      `const markedSent = m => m.status === "sent" || m.status === "bounce";
     async function mark(message, checked) {
       if(busy) return;
       setBusy(true); setSavingMark({id:message.id,checked}); setSaveError("");
       try {
         await api.addOutreachEvent({id:crypto.randomUUID(),message_id:message.id,
           kind:checked?"sent":"draft",occurred_at:new Date().toISOString(),
           source:"Ei workbench",note:checked?"Marked sent":"Cleared sent checkbox"});
         await reload();
       } catch(err) {setSaveError(err instanceof Error?err.message:"Could not save outreach status");}
       finally {setSavingMark(null);setBusy(false);}
     }
     const rows = useMemo`,
    ],
    [
      'const filtered = rows.filter(m =>',
      'const filtered = rows.filter(m => (!hideSent || !markedSent(m)) &&',
    ],
    [
      'value: messagesWith("sent")',
      'value: filtered.filter(markedSent).length',
    ],
    [
      '<SearchBox value={search}',
      '<label className="sent-filter"><input type="checkbox" checked={hideSent} onChange={e=>setHideSent(e.target.checked)}/> Hide sent</label><SearchBox value={search}',
    ],
    [
      '{data.sync &&',
      '{saveError && <p role="alert">{saveError}</p>}{data.sync &&',
    ],
    ['{columns.map', '<th scope="col">Sent</th>{columns.map'],
    [
      '<td><button type="button" disabled={busy}',
      '<td><input type="checkbox" data-sent-key={m.id} aria-label={`Outreach sent to ${m.business}: ${m.subject}`} checked={savingMark?.id===m.id?savingMark.checked:markedSent(m)} disabled={busy} onClick={e=>e.stopPropagation()} onChange={e=>void mark(m,e.target.checked)}/></td><td><button type="button" disabled={busy}',
    ],
    ['colSpan={6}', 'colSpan={7}'],
  ];
  for (const [before, after] of replacements) {
    if (!source.includes(before))
      throw Error('Unrecognized outreach workbench: ' + before);
    source = source.replace(before, after);
  }
  return source;
}
