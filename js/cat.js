// Narcyz, the cat who runs the wardrobe and thinks it is about him. All his lines live here.
const LINES = {
  tap: [
    'Yes, yes. You may look at me.', 'You tapped my face. Excellent taste. It is my best side. They are all my best side.', 'I was not asleep. I was letting the room admire me.', 'Careful. Fingerprints on perfection are very hard to get out.',
    'The mirror and I have been together for years. We are very happy.', 'I once saw a cat as handsome as me. It was a window.', 'People ask how I stay humble. I do not. Next question.', 'My whiskers are naturally this symmetrical. Scientists have cried.',
    'I would tell you my beauty routine, but it is simply being born.', 'Applause is acceptable. So is tuna.', 'Some cats chase mice. Mice send me letters.', 'If you need inspiration, I can stand here a little longer.',
    'I named this app after the second most important thing in the room.', 'I do not shed. I leave souvenirs.', 'Today’s forecast: me, with a chance of more me.', 'I had nine lives. I used the first eight getting ready.',
    'The moon is only bright because it faces my window.', 'I invented purple. I do not like to talk about it. Ask me about it.', 'You have beautiful eyes. I can see myself in them.', 'My fan club meets on Tuesdays. I am the chair, the secretary and the cake.',
    'I am told others also have opinions. How sweet.', 'A portrait of me would improve that wall. And that one. And the ceiling.', 'I tried modesty once. It did not suit my colouring.', 'Do not be nervous. Everyone is, at first.',
    'I can sew, sing and sit. Mostly I sit. Breathtakingly.', 'Somewhere a sculptor is giving up because of my cheekbones.', 'Yes, the crown is real. The kingdom is pending.', 'I read a book about me last night. I also wrote it. Five stars.',
    'My reflection blinked first. It always does.', 'When I walk in, curtains close out of respect.', 'I am not ignoring you. I am giving you time to think of a compliment.', 'You could rename your avatar after me. Just an idea. A very good one.',
    'I have a twin. He lives in the spoon.', 'Poets have tried. Nothing rhymes with me.', 'Every room has a centre. I simply sit down and it moves.', 'I forgive you for looking away just now.',
  ],
  hello: ['You came back! I knew you could not stay away from me.', 'There you are. I have been gorgeous for hours with nobody watching.', 'Welcome back. I missed being looked at.', 'Ah, my audience.', 'You are late. I aged beautifully.', 'I kept the room exactly as you left it: full of me.'],
  night: ['It is late. Some of us wake up like this, but you need sleep.', 'Up at this hour? I glow in the dark, so I understand.'],
  surprise: ['I chose that with my eyes closed. Still genius.', 'Random? Please. That was instinct.', 'You are welcome.', 'I call this look “almost me”.', 'Bold. Nearly as bold as my profile.', 'I would wear it better, but we cannot all be the cat.', 'Fashion is brave. I am braver. This is somewhere in between.', 'Nobody has ever worn that before. I take full credit.'],
  off: ['Everything off? I have worn only fur my whole life and look at me. Please, look at me.', 'A blank canvas. I am a finished painting, personally.', 'Back to basics. I skipped basics.', 'Simple. Honest. I will stand next to it and help.'],
  set: ['A whole outfit at once? I respect the confidence. I taught it.', 'Lovely. Turn round. No, not for them, so I can see myself in the buttons.', 'That is what I would pick for my assistant.', 'Good. Now we only need a smaller one, with room for a tail.'],
  person: ['Someone new! Tell them who I am. Slowly, so they can take it in.', 'Another admirer. I will find them a place in the queue.', 'Hello, stranger. Yes, it is really me.'],
  saved: ['You made that? In my studio, under my influence? I accept the praise.', 'A masterpiece. I inspired it just by sitting nearby.', 'I shall allow it in the wardrobe, next to my portraits.', 'Sign it. Then sign my name above yours.', 'Very good. I have only been jealous twice, and that was also of me.'],
  finish: ['I steadied your lines, stitched everything down and hemmed the edges. It is still your design. The elegance is mine.', 'I evened the seams and tidied the edges. I did it without looking, because I was looking at myself.', 'Every stitch is straight now. I simply stared at it until it behaved.', 'Your idea, my paws. I have smoothed the lines and hemmed it all. You may thank me twice.', 'Hemmed, pressed and stitched down. I only stopped four times to admire my work. And my face.'],
};
// Things he notices about what is being worn
const NOTICES = [
  [w => /cat/.test(w.cut) || /cat\b/i.test(w.name || ''), ['Dressed as a cat! Finally, a role model.', 'Cat ears. Imitation is the least you could do.']],
  [w => /crown|tiara/.test(w.cut), ['Two crowns in one room? Mine is bigger. I checked.', 'A nice little crown. I have one for weekdays too.']],
  [w => /^hat_(bunny|bear)|animal/.test(w.cut), ['An animal costume, and not a cat? I need a moment.']],
  [w => /^hat_/.test(w.cut), ['A hat! Good for people whose ears are not perfect.']],
  [w => w.cut === 'necklace' || w.cut === 'earrings', ['Shiny. I can see a tiny me in it.']],
  [w => w.cut === 'glasses', ['Glasses! All the better to see me with.']],
  [w => /cape/.test(w.cut), ['A cape suits a hero. Or someone standing near one. Hello.']],
  [w => /boot|sneaker|runner|oxford|pump|heel/.test(w.cut), ['Nice shoes. I have four feet, so I would need two pairs. And a parade.']],
  [w => /tutu|gown|maxidress/.test(w.cut), ['Twirl. Now imagine it was me. Better, isn’t it?']],
  [w => w.fabric === 'fur' || /fur/.test(w.cut), ['Fur? Mine is real, and still attached. Obviously superior.']],
  [w => w.fabric === 'sequin', ['So much sparkle. Almost distracting from me. Almost.']],
  [w => w.raw != null || w.draft, ['You wore your own design! I also only wear originals.']],
];
const bags = {};
/** A line for the occasion. Every line is used once before any comes round again. */
export function line(kind, worn = []) {
  if (kind === 'tap' && Math.random() < .3) { const l = NOTICES.filter(([f]) => worn.some(f)); if (l.length) { const n = l[Math.random() * l.length | 0]; return draw('notice' + NOTICES.indexOf(n), n[1]); } }
  const hour = new Date().getHours(); if (kind === 'hello' && (hour >= 23 || hour < 5)) kind = 'night';
  return draw(kind, LINES[kind]);
}
function draw(key, all) {
  const b = bags[key] ||= { left: [], last: null };
  if (!b.left.length) { b.left = [...all]; for (let i = b.left.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b.left[i], b.left[j]] = [b.left[j], b.left[i]]; } if (all.length > 1 && b.left.at(-1) === b.last) b.left.reverse(); }
  return b.last = b.left.pop();
}
