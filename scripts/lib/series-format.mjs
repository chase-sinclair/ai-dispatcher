export function getOpeningCaption(series, windowStart, windowEnd) {
  if (series === 'weekend') return 'Weekend AI news you missed 👇';
  if (series === 'rumors') return "🚨 AI RUMORS circulating - what's potentially coming next:";
  if (series === 'battle_labs') {
    const date = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', month: 'long', day: 'numeric',
    }).format(new Date(windowEnd));
    return '⚔️ AI Battle Labs | Week ending ' + date;
  }
  const hours = (Date.parse(windowEnd) - Date.parse(windowStart)) / 3600000;
  if (hours === 72) return 'In case you missed AI over the last 72 hours:';
  if (hours === 48) return 'In case you missed AI over the last 48 hours:';
  if (hours >= 156 && hours <= 180) return 'In case you missed AI this week:';
  return 'In case you missed AI over the last few days:';
}

export function validateSeriesFormat({ series, openingCaption, text, claimMap }) {
  const errors = [];
  const lines = text.split(/\r?\n/);
  if (openingCaption && lines[0] !== openingCaption) errors.push('Opening caption must match the edition exactly');
  const body = lines.slice(openingCaption ? 1 : 0);
  if (body.some(line => /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(line))) {
    errors.push('Emojis are only allowed in the specified opening caption');
  }

  const headings = body.filter(line => /^# \S/.test(line));
  if (series === 'rumors') {
    if (headings.length < 3 || headings.length > 5 || !/^# \S/.test(body.find(line => line.trim()) || '')) {
      errors.push('AI Rumors must open its body with a literal # heading and contain 3–5 rumor items');
    }
    if (headings.length !== claimMap.length || claimMap.some((entry, index) => entry.bullet !== index + 1)) {
      errors.push('Every rumor heading must map to one evidence entry in display order');
    }
    body.forEach((line, index) => {
      if (/^# \S/.test(line) && !/^[^#\s]/.test(body[index + 1] || '')) {
        errors.push('Each rumor heading must be followed by supporting prose');
      }
    });
  }
  const invalidHash = body.some(line => {
    const content = series === 'rumors' ? line.replace(/^# (?=\S)/, '') : line;
    return /(^|\s)#(?:\s|[\p{L}\p{N}_#]|$)/u.test(content);
  });
  if (invalidHash) errors.push('Hash markers are only allowed on AI Rumors headings');
  if (['general', 'weekend'].includes(series) && claimMap.length > 12) {
    errors.push('Roundup exceeds the maximum of 12 stories');
  }
  return errors;
}
