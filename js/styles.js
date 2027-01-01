// Hairstyles and facial hair on offer, in the order of the pictures in assets/thumbs (tools/build_thumbs.mjs hair beards).
export const HAIR_GROUPS = {
  Short: [[null, 'Shaved'], ['buzz', 'Buzz cut'], ['fade', 'Fade'], ['short01', 'Short crop'], ['short02', 'Messy short'], ['spiky', 'Spiky'], ['short04', 'Slicked back'], ['neat', 'Quiff'], ['pompadour', 'Side part'], ['layered', 'Layered crop'], ['short03', 'Side sweep'], ['curls', 'Short curls']],
  'Bobs and medium': [['bob02', 'Bob'], ['bluntbob', 'Blunt bob'], ['fringebob', 'Bob with fringe'], ['curledbob', 'Tucked bob'], ['angledbob', 'Angled bob'], ['longfringe', 'Flicked bob'], ['bob01', 'Swoop bob'], ['wavybob', 'Wavy bob'], ['layeredbob', 'Layered bob'], ['bouncy', 'Bouncy layers'], ['midfringe', 'Long fringe'], ['afro01', 'Afro']],
  Long: [['long01', 'Long'], ['hazel', 'Centre parting'], ['longlayers', 'Long layers'], ['waves', 'Long waves']],
  'Tied up': [['ponytail01', 'Ponytail'], ['braid01', 'Braid'], ['updo', 'Updo'], ['braidbun', 'Braided bun'], ['afropuff', 'Afro puffs']],
};
export const HAIRS = Object.values(HAIR_GROUPS).flat();
export const BEARD_STYLES = [[null, 'None'], ['stubble', 'Stubble'], ['short', 'Short beard'], ['full', 'Full beard'], ['long', 'Long beard'], ['viking', 'Viking beard'], ['circle', 'Circle beard'], ['goatee', 'Goatee'], ['chinstrap', 'Chin strap'], ['sideburns', 'Sideburns'], ['pencil', 'Pencil'], ['moustache', 'Moustache'], ['walrus', 'Walrus'], ['handlebar', 'Handlebar']];
