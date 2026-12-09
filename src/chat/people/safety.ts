// "Check it's really them": eight words two people read to each other once. Both PCs work the
// words out from the two Lens IDs, so if someone sat in the middle with other keys the words would
// differ. 8 words from 256 is 64 bits. Reference: docs/CHAT_PEOPLE.md §5.

/** 256 short, easy-to-say words. The list is part of the protocol: never reorder or change it. */
export const SAFETY_WORDS: readonly string[] = `
  acorn amber anchor apple apron arrow atlas autumn badge baker bamboo banjo barrel basin beach beacon
  berry birch bison blanket bloom boat bonnet book bottle branch brass bread breeze brick bridge brook
  brush bucket butter button cabin cactus camel candle canoe canvas canyon carpet castle cedar chalk cherry
  chest chimney cider cinder circle citrus clay cliff clock cloud clover coast cobalt cocoa comet compass
  copper coral corner cotton cradle crane crater cricket crown crystal curtain daisy dawn delta desert dolphin
  domino dove dragon drum dune eagle earth echo elbow ember engine fabric falcon feather fern ferry
  fiddle field finch flame flint flute forest fossil fountain fox frost galaxy garden garnet gate ginger
  glacier glove gold granite grape gravel harbor harvest hazel heron hill honey horizon igloo indigo iron
  island ivory ivy jacket jade jasmine jungle juniper kayak kettle kite ladder lagoon lake lantern laurel
  lemon lilac linen lotus lunar magnet mango maple marble market meadow melon mesa mint mirror mitten
  monsoon moss mountain mural nectar needle nest nickel nine north oasis oat ocean olive onyx orbit
  orchard otter owl paddle palm panda paper parrot pebble pepper piano pillow pine planet plum pocket
  pond poppy prairie puzzle quarry quartz quill quilt rabbit radio raft rain raven reef ribbon river
  robin rocket rose saddle sage sail salmon sand satin scarf shadow shell silver sketch sled snow
  sparrow spice spruce stone storm sugar summer sunset swan table thistle thunder tiger timber toast topaz
  tower trail tulip tundra valley velvet violet walnut water willow window winter wolf yarn zebra zinc
`.trim().split(/\s+/);

export const SAFETY_WORD_COUNT = 8;

/** The same eight words on both PCs, whichever of the two asks. */
export async function safetyWords(idA: string, idB: string): Promise<string[]> {
  const text = "lens-chat-safety-v1|" + [idA, idB].sort().join("|");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...hash.slice(0, SAFETY_WORD_COUNT)].map((b) => SAFETY_WORDS[b]);
}
