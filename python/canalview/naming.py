"""Human-readable puzzle names, croc-style: <rows>x<cols>-word-word-word.

The name is a fingerprint of EVERY setting that shapes the puzzle (size, seed, depth limits,
filters, fill range, ...). Same settings -> same name; change any setting -> a different name.
It is a label, not a code: it does not feed the random generator (so old seeds still produce
the same puzzles) and it cannot be turned back into settings.
"""
import hashlib

NAME_VERSION = 1

WORDS = tuple("""
acorn amber anchor apple arrow aspen atlas aurora badger bamboo banjo barley basil beacon berry birch
bison bluff bottle bramble breeze bridge bronze brook buckle butter cactus candle canoe canyon carbon
castle cedar cherry chime cider cinder clover cobalt comet copper coral cotton cradle crane creek
crest cricket crystal cypress daisy dawn delta desert dolphin dragon drift dune eagle ember emerald
engine falcon feather fennel fern ferry fiddle finch fjord flame flint forest fossil fox frost galaxy
garden garnet geyser ginger glacier globe granite grove gull hammer harbor hazel heron hickory hollow
honey horizon iris island ivory jade jasmine jigsaw juniper kayak kettle kite lagoon lantern laurel
lava lemon lilac linen lotus lunar magnet maple marble meadow melon mesa meteor mint mirror moss
mountain nectar nickel nimbus oasis olive onyx orbit orchid otter oyster paddle panda pearl pebble
pepper pine planet plum pocket pollen poppy prairie prism pumpkin quartz quill rabbit raven reef
ridge river robin rocket saddle saffron sage sailor salmon sand sapphire shadow shell silver sketch
slate sparrow spruce squid stone storm summit sunset swan thistle thunder tiger timber topaz tulip
tundra turtle valley velvet violet walnut wave willow window winter wolf wren yarrow zephyr zenith
coconut compass cookie cosmos dingo eclipse ferret gadget hobbit igloo jungle koala lizard mango
muffin noodle octopus parrot pretzel puzzle rainbow sundial teapot tunnel unicorn vortex walrus
yogurt zebra riddle maze
badge bakery biscuit blossom bucket canvas cabin chestnut cloud domino dumpling fable flute
glider gravel harvest jelly sprout locket lullaby marmot mosaic napkin nutmeg paper
pillow pixel
""".split())
assert len(WORDS) == 256 and len(set(WORDS)) == 256, (len(WORDS), len(set(WORDS)))


def _fmt(v):
    if v is None:
        return "-"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, float):
        return format(v, ".6g")
    return str(v)


def settings_key(**settings) -> str:
    """Canonical text of the settings (sorted, floats rounded to 6 significant digits)."""
    return "|".join(f"{k}={_fmt(settings[k])}" for k in sorted(settings))


def puzzle_name(rows: int, cols: int, **settings) -> str:
    """Name for a puzzle made with these settings, e.g. '10x10-amber-otter-canyon'."""
    key = f"canal-view-name-v{NAME_VERSION}|rows={rows}|cols={cols}|" + settings_key(**settings)
    d = hashlib.sha256(key.encode()).digest()
    return f"{rows}x{cols}-" + "-".join(WORDS[b] for b in d[:3])
