"""Writes src/entities/lemma/config/plain-words.ts.

    python3 scripts/plain-words.py

One plain sentence per lemma, written by hand below. A sentence is also given
to every other lemma with exactly the same statement and to the one a library
lemma was copied from. Run `pnpm data` first: the ids come from its index.
"""

import gzip
import json
import sys
from pathlib import Path

MAIN = Path(__file__).resolve().parent.parent
INDEX = MAIN.parent / "shared/data/data/index.jsonl.gz"
OUT = MAIN / "src/entities/lemma/config/plain-words.ts"

BOOL = "A boolean is either true or false."
FOUND = "When the element at i exists, get_or returns it and ignores the default."
GRID = "A row and a column inside a grid give a flat index inside the grid."
UNITS = "If a is below b, then a whole units plus one more still fit in b units."

WORDS = {
    # This library
    "rattle_lemmas.Bits.bit-test": "Shifting right by t and masking with 1 reads bit t as 1 or 0.",
    "rattle_lemmas.Bits.count_ones-same": "Two numbers that agree on their low w bits have the same count of ones there.",
    "rattle_lemmas.Bits.mod-two-pow_of_le": "A number divisible by a bigger power of two is divisible by every smaller one.",
    "tactic.both_ways": "Two booleans that imply each other are equal.",
    "tactic.never_true": "A boolean that can never be true is false.",
    "tactic.drop_none": "Dropping zero elements leaves the list as it was.",
    "tactic.eight": "A list of length 8 with known elements equals those eight elements written out.",
    "tactic.four": "A list of length 4 with known elements equals those four elements written out.",
    "tactic.nat_equal": "When comparing two numbers gives Equal, the numbers are equal.",
    "rattle_lemmas.Decimal.length-digits_within": "The digits produced with a given fuel are at most fuel + 1 long.",
    "rattle_lemmas.Elem.drop-suc-set": "Writing at index i does not change what comes after it.",
    "rattle_lemmas.Elem.ext_get_or_zero": "Two number lists of the same length that agree at every index are equal.",
    "rattle_lemmas.Elem.get_elem?-drop": "Element i after dropping n is element n + i of the original list.",
    "rattle_lemmas.Elem.get_elem?-map": "Mapping f over a list maps the element at each index.",
    "Rattle.core.crate.proofs.Values.Text.Lines.ends_with": "A list whose last element is x is everything before it, plus x.",
    "rattle_lemmas.Elem.get_elem?-append_right": "An index past the first list of an append lands in the second list.",
    "Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found": FOUND,
    "rattle_lemmas.Elem.get_elem?-append-last": "The last element of a list with x appended is x.",
    "rattle_lemmas.Elem.ext_get_elem?_of_length": "Two lists of the same length that agree at every index are equal.",
    "tactic.half_again": "Eight big-endian bytes of a number below 2^64 read back as the same number.",
    "rattle_lemmas.Endian.of_little_endian-little_endian": "Little-endian bytes of a number that fits read back as the same number.",
    "rattle_lemmas.List.drop_at_suc": "Dropping up to index i leaves the element at i, then the rest.",
    "rattle_lemmas.List.drop_set": "After writing at an index, dropping up to it gives the new element, then the old rest.",
    "rattle_lemmas.List.take-append-drop-take": "A prefix plus the slice that follows it is the longer prefix.",
    "rattle_lemmas.List.append-four": "Appending four elements one at a time is appending all four at once.",
    "rattle_lemmas.List.nil-or-snoc": "A list is either empty or a front part plus one last element.",
    "rattle_lemmas.List.take-take_of_le": "Taking fewer elements from a longer prefix is taking them from the list.",
    "rattle_lemmas.List.get_or-zeros": "Reading anywhere in a list of zeros with default zero gives zero.",
    "rattle_lemmas.List.get_or-of-get_elem?": FOUND,
    "tactic.joined": "Appending equal lists to equal lists gives equal lists.",
    "rattle_lemmas.List.of_big_endian-append": "The big-endian value of two joined lists is the first shifted left, plus the second.",
    "rattle_lemmas.List.of_big_endian-snoc": "One more byte at the end multiplies the big-endian value by 256 and adds the byte.",
    "rattle_lemmas.List.read-at": "When the element at i exists, i is inside the list and get_or reads the same value.",
    "rattle_lemmas.List.reading-value-step": "The value of the last i + 1 bytes is the next byte times 256^i, plus the value of the last i.",
    "Rattle.std.crate.proofs.Collections.Ordered.Walks.Testing.same_parts": "Two equal appends that split at the same length have equal parts.",
    "rattle_lemmas.List.set-zeros": "Writing v at the last of k + 1 leading zeros leaves k zeros, then v.",
    "rattle_lemmas.List.take_at_suc": "Taking one more element adds the element at that index to the prefix.",
    "rattle_lemmas.List.take-drop-take": "A window that ends inside a prefix is the same window of the whole list.",
    "rattle_lemmas.Lookup.get-front": "Appending one element does not change what an existing index holds.",
    "rattle_lemmas.Lookup.get_elem?-append-singleton": "An element of a list with y appended comes from the list, or is y at the end.",
    "rattle_lemmas.Lookup.replicate-items": "Every element of a list of copies of x is x.",
    "rattle_lemmas.Lookup.same-elem": "Reading the index you just wrote gives the value you wrote.",
    "rattle_lemmas.Lookup.set-mid": "Writing just past the front part replaces the first element of the rest.",
    "rattle_lemmas.Lookup.take-le": "Taking m elements gives a list no longer than m.",
    "tactic.lt-succ": "A number below i + 1 is either below i or equal to i.",
    "tactic.cases_lt": "For any two numbers, a is below b or b is at most a.",
    "rattle_lemmas.Nat.count_ones-le-width": "The count of ones in w bits is at most w.",
    "rattle_lemmas.Nat.dvd-sub-of-mod": "Two numbers with the same remainder differ by a multiple of the divisor.",
    "rattle_lemmas.Nat.gcd_step": "One step of Euclid's algorithm keeps the gcd.",
    "rattle_lemmas.Nat.mod-pow-mod": "Reducing the base modulo limit first does not change the power modulo limit.",
    "rattle_lemmas.Nat.of_big_endian-big_endian": "A number written as count big-endian bytes reads back modulo 256^count.",
    "tactic.one_more_unit": "If i is below j, then i whole units plus one more still fit in j units.",
    "tactic.order": "For any two numbers, a is at most b or b is below a.",
    "rattle_lemmas.Nat.pow-mul": "Raising to m times k is raising to m, then to k.",
    "rattle_lemmas.Nat.pow-rem": "If x^a and x^b both leave remainder 1, so does x to the power a mod b.",
    "rattle_lemmas.Nat.div-mod-unique-scaled": "A division with both sides scaled by p scales back down with the same quotient.",
    "tactic.three_ways": "Two numbers are either less, equal or greater.",
    "rattle_lemmas.Powers.pow256": "256 to the n is 2 to the 8n.",
    "rattle_lemmas.List.drop-at": "Dropping the front part and one more element of an append leaves the rest.",
    "rattle_lemmas.List.drop-off": "Dropping the whole first list and k more is dropping k from the second.",
    "rattle_lemmas.List.encode_all_append": "Encoding two joined lists is joining their encodings.",
    "rattle_lemmas.List.get_elem?-of-map": "An element of a mapped list is f applied to the element at the same index.",
    "rattle_lemmas.Endian.of_little_endian-zeros": "A list of zeros reads as zero in little-endian.",
    "rattle_lemmas.Endian.of_little_endian-append-zeros": "Zeros at the end do not change a little-endian value.",
    "rattle_lemmas.Endian.little_endian-length": "A number written as n little-endian bytes takes exactly n bytes.",
    "rattle_lemmas.List.eq-take-append-last": "A list whose last element is q is everything before it, plus q.",
    "rattle_lemmas.Slice.drop-split": "Dropping to an index inside the list leaves a first element and the rest.",
    "rattle_lemmas.Slice.drop_take_swap": "Cut the end off first or the start off first. The same middle is left.",
    "rattle_lemmas.Slice.take-append-add": "Taking the whole first list and n more is the first list plus n from the second.",
    "rattle_lemmas.Slice.take-append-take-drop": "A longer prefix is a shorter prefix plus the slice between them.",
    # Proofs to paste
    "tactic.and-both": "If a and b are both true, a && b is true.",
    "tactic.and-false": "Anything && false is false.",
    "tactic.and-l": "If a && b is true, a is true.",
    "tactic.and-left": "If a && b is true, a is true.",
    "tactic.and-r": "If a && b is true, b is true.",
    "tactic.and-right": "If a && b is true, b is true.",
    "tactic.and_true_r": "a && true is just a.",
    "tactic.bcase": BOOL,
    "tactic.bit": "Choosing between 2^64 and 0 is choosing between 1 and 0, then scaling by 2^64.",
    "tactic.bool-split": BOOL,
    "tactic.both": "If a && b is true, both a and b are true.",
    "tactic.both_true": "If a and b are both true, a && b is true.",
    "tactic.by-sym": "If eqb is false one way round, it is false the other way round.",
    "tactic.cancelled": "A common nonzero factor can be cancelled from both sides.",
    "tactic.cond-le": "A flag turned into 1 or 0 is at most 1.",
    "tactic.cond_not": "Negating the test swaps the two branches.",
    "tactic.cond_same": "A choice between two equal branches is that value.",
    "tactic.cond_some": "If a guarded some x comes out as some b, the guard was true and x is b.",
    "tactic.counted": "A flag turned into 1 or 0 is at most 1.",
    "tactic.either": "If p || q is true, one of them is true.",
    "tactic.empty": "A list shorter than 1 is empty.",
    "tactic.eq-true": "Equal numbers make eqb true.",
    "tactic.eqb-self": "eqb of a number with itself is true.",
    "tactic.eqb-sym": "eqb gives the same answer either way round.",
    "tactic.eqb-true": "If eqb says true, the numbers are equal.",
    "tactic.eqb_false": "Different numbers make eqb false.",
    "tactic.eqb_refl": "eqb of a number with itself is true.",
    "tactic.eta4": "A list of length 4 equals its four elements read one by one.",
    "tactic.first-power": "Any number to the power 1 is itself.",
    "tactic.floor_mono": "Division by the same number keeps order.",
    "tactic.gap-add": "A number plus the gap up to a bigger one gives the bigger one.",
    "tactic.go": "If not b is true, b is false.",
    "tactic.grows": "Multiplying by a radix of at least 1 never makes a number smaller.",
    "tactic.guarded": "If a guarded option comes out as some a, the guard was true and the option was some a.",
    "tactic.idx_lt": GRID,
    "tactic.is_same": "If eqb says true, the numbers are equal.",
    "tactic.le_of_square_le": "If x squared is at most y squared, x is at most y.",
    "tactic.leb-t": "If leb says true, x is at most y.",
    "tactic.leb_false": "If y is below x, leb x y is false.",
    "tactic.length-zero": "A list whose length is not above zero is empty.",
    "tactic.less": "If ltb says true, i is below j.",
    "tactic.list5_eq": "A list of length 5 with known elements equals those five elements written out.",
    "tactic.lt-true": "If a is below b, ltb says true.",
    "tactic.ltb-cases": BOOL,
    "tactic.ltb-false-of-le": "If b is at most a, ltb a b is false.",
    "tactic.ltb-true": "If ltb says true, a is below b.",
    "tactic.ltb-true-of-lt": "If a is below b, ltb says true.",
    "tactic.ltb_false": "If y is at most x, ltb x y is false.",
    "tactic.mod_small": "A number below the divisor is its own remainder.",
    "tactic.mul-step": UNITS,
    "tactic.mul-suc-le": UNITS,
    "tactic.nil-app": "Appending to the empty list gives the list itself.",
    "tactic.nil-append": "If an append is empty, its first part is empty.",
    "tactic.nil-cons": "The empty list is never a list with a first element.",
    "tactic.none_some": "None is never Some.",
    "tactic.not-false": "If not b is false, b is true.",
    "tactic.not-true": "A boolean that can never be true is false.",
    "tactic.not_both": "Not (a and b) is (not a) or (not b).",
    "tactic.not_true": "If not b is true, b is false.",
    "tactic.opt_cases": "An option is either none or some value.",
    "tactic.opt_none": "An option that is never Some is None.",
    "tactic.or-false": "a || false is just a.",
    "tactic.or-t-r2": "If b is true, a || b is true.",
    "tactic.or-true-left": "If a is true, a || b is true.",
    "tactic.orT": "If a || b is true, one of them is true.",
    "tactic.pos_eq_suc": "A positive number is one more than some number.",
    "tactic.pos_of_eqb_zero_false": "A number that eqb says is not zero is positive.",
    "tactic.pow256-pos": "256 to any power is positive.",
    "tactic.pow256-suc": "256 to the n + 1 is 256 times 256 to the n.",
    "tactic.pow2_add": "2 to a sum is the product of the two powers.",
    "tactic.pow2_pos": "2 to any power is at least 1.",
    "tactic.product-some": "The product of two positive numbers is positive.",
    "tactic.pushed-some": "A list with a byte appended is never empty.",
    "tactic.row_before": GRID,
    "tactic.same": "If not (beq a b) is false, a and b are equal.",
    "tactic.scale-sum": "A common factor can be taken out of a sum.",
    "tactic.shl1_mod256": "1 shifted left by fewer than 8 bits still fits in a byte.",
    "tactic.side~07174ee447": "A number below y + 1 is either below y or equal to y.",
    "tactic.side~23694053c2": "Two different numbers are ordered one way or the other.",
    "tactic.signed_unsigned_32": "A 32-bit value turned unsigned and back to signed is unchanged.",
    "tactic.slice-done-b": "A slice whose end is not past its start is empty.",
    "tactic.some-inj": "If Some a equals Some e, a equals e.",
    "tactic.some-letters": "eqb of n + 1 and 0 is false.",
    "tactic.some_same": "If Some a equals Some b, a equals b.",
    "tactic.sq": "a times a is a to the power 2.",
    "tactic.square-le": "If a is at most b, a squared is at most b squared.",
    "tactic.square_lt": "If x is below y, x squared is below y squared.",
    "tactic.suc_mul": "(a + 1) times n is a times n plus n.",
    "tactic.sucp": "A positive number is one more than itself minus 1.",
    "tactic.take-zero": "Taking zero elements gives the empty list.",
    "tactic.tf": "A boolean cannot be both true and false.",
    "tactic.then_equal": "If two chained comparisons give Equal, each of them gave Equal.",
    "tactic.true-eqb": "Equal numbers make eqb true.",
    "tactic.true_ne_false": "true is not false.",
    "tactic.win_lt": GRID,
    "tactic.zero-mod": "Zero modulo anything is zero.",
    "tactic.zero-of": "A remainder by 2 that is not 1 is 0.",
    # Rattle's own lemmas that people re-prove most
    "Rattle.core.specs.Lemmas.Unsafe.Elements.is_nil": "A list of length zero is empty.",
    "std.Option.some-injective": "If some a equals some b, a equals b.",
    "native.List.drop_of_length-le": "Dropping at least the whole length leaves nothing.",
    "native.List.take_left": "Taking the length of the first list from an append gives the first list.",
    "native.List.drop_left": "Dropping the length of the first list from an append leaves the second.",
    "Rattle.std.specs.System.Lemmas.Net.true_or_false": BOOL,
    "Rattle.core.specs.Lemmas.Traits.Hash.both": "If a && b is true, both a and b are true.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.at_bound": "An index that holds an element is inside the list.",
    "native.List.take_of_length-le": "Taking at least the whole length gives the whole list.",
    "native.Bool.eqb-eq-false_iff": "eqb is false exactly when the numbers differ.",
    "native.List.length-append": "The length of an append is the sum of the lengths.",
    "native.List.drop-drop": "Dropping twice is dropping the sum.",
    "Rattle.core.specs.Derive.Drops.earlier": "If one && other is true, one is true.",
    "Rattle.core.specs.Derive.Drops.latest": "If one && other is true, other is true.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.at_set_other": "Writing at one index does not change another index.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.take_written": "After writing at i, the prefix through i is the old prefix plus the new element.",
    "native.Bool.eqb-eq-true_iff": "eqb is true exactly when the numbers are equal.",
    "native.List.take-length": "Taking the whole length gives the whole list.",
    "std.Option.none-ne-some": "none is never some.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.drop_at": "Dropping up to index i leaves the element at i, then the rest.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.at_set_same": "Reading the index you just wrote gives the value you wrote.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.take_at": "Taking one more element adds the element at that index to the prefix.",
    "native.List.length-take_of_le": "Taking i elements from a list at least that long gives exactly i.",
    "native.List.take-add": "A prefix of n + m is a prefix of n plus the next m.",
    "native.List.get_or-eq_default": "Reading past the end with get_or gives the default.",
    "native.List.replicate-append-replicate": "n copies joined to m copies of the same value are n + m copies.",
    "std.Bool.and-true": "b && true is just b.",
    "std.List.Basic.append-nil": "Appending the empty list changes nothing.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.has_some": "Every index inside the list holds some element.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.at_front": "An index inside the first list of an append reads from the first list.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.at_end": "A list with x appended holds x at its old length.",
    "Rattle.std.specs.Lemmas.Hashed.by_option": "An option is either none or some value.",
    "native.List.take-append-drop": "The first i elements followed by the rest are the whole list again.",
    "native.List.drop-length": "Dropping the whole length leaves nothing.",
    "native.List.drop-append_of_le": "Dropping inside the first list of an append leaves the second untouched.",
    "native.List.get_or-drop": "Reading index i after dropping n reads index n + i of the original.",
    "solver.NatOrder.div-le-div_right": "Division by the same number keeps order.",
    "std.Bool.and-eq-true_iff": "a && b holds exactly when both a and b hold.",
    "std.Bool.and-false": "Anything && false is false.",
    "std.List.append_cancel_left": "A common front part can be cancelled from two equal appends.",
    "std.List.Basic.append_assoc": "Three appended lists give the same result however you group them.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.same_or_not": "Two numbers are either equal or different.",
    "Rattle.core.specs.Lemmas.Unsafe.Elements.at_take": "An index inside a prefix reads the same as in the whole list.",
    "Rattle.std.specs.Lemmas.Streams.has_first": "A list with a first element is that element, then the rest.",
    "native.Bits.two-pow-pos": "2 to any power is positive.",
    "native.Bits.two-pow-le-two-pow": "A bigger exponent gives a power of two at least as big.",
    "native.Bool.ltb-eq-true_iff": "ltb is true exactly when m is below n.",
    "native.List.length-drop": "Dropping i elements shortens the list by i.",
    "native.List.length-set": "Writing an element does not change the length.",
    "native.List.length-replicate": "A list of n copies has length n.",
    "native.List.take-append_of_le": "A prefix that fits in the first list of an append ignores the second.",
    "native.List.get_elem?-eq-none": "Reading past the end gives none.",
    "native.List.take-set_of_le": "Writing at or after index n does not change the first n elements.",
    "native.List.length-map": "Mapping keeps the length.",
    "native.List.length-reverse": "Turn a list around and it still has as many elements.",
    "native.Nat.mul-le-mul_left": "Multiplying both sides by the same number on the left keeps order.",
    "native.Nat.mul-le-mul_right": "Multiplying both sides by the same number on the right keeps order.",
    "native.Numerals.add-one-le": "If n is below m, n + 1 is at most m.",
    "std.Bool.false≢true": "false is not true.",
    "std.Bool.or-false": "b || false is just b.",
    "std.Bool.and_assoc": "Three booleans joined with && give the same result however you group them.",
    "std.Bool.and_comm": "a && b is the same as b && a.",
    "std.List.map-append": "Mapping over an append is appending the two mapped lists.",
    "std.List.Basic.head-eq_of_cons-eq": "Equal non-empty lists have equal first elements.",
    "std.List.Basic.tail-eq_of_cons-eq": "Equal non-empty lists have equal rests.",
    "Rattle.alloc.specs.Lemmas.Rules.set_again": "Writing the value an index already holds changes nothing.",
    "Rattle.alloc.specs.Lemmas.Rules.none_between": "Taking i elements and then dropping i leaves nothing.",
}


with gzip.open(INDEX, "rt") as lines:
    next(lines)  # the header
    by_id = {card["id"]: card for card in map(json.loads, lines)}

unknown = sorted(set(WORDS) - set(by_id))
if unknown:
    sys.exit(f"no such lemma: {unknown}")

words = dict(WORDS)
for lemma_id, sentence in WORDS.items():
    origin = by_id[lemma_id].get("copiedFrom")
    if origin in by_id:
        words.setdefault(origin, sentence)

by_statement = {}
for lemma_id, sentence in words.items():
    statement = by_id[lemma_id]["statement"]
    if statement:
        by_statement.setdefault(statement, sentence)
for card in by_id.values():
    if card["statement"] in by_statement:
        words.setdefault(card["id"], by_statement[card["statement"]])

rows = "".join(
    f"  {json.dumps(key, ensure_ascii=False)}:\n"
    f"    {json.dumps(words[key], ensure_ascii=False)},\n"
    for key in sorted(words)
)
OUT.write_text(
    "// Written by scripts/plain-words.py. Edit the sentences there.\n"
    "// One plain sentence for the lemmas people meet first.\n"
    "export const PLAIN_WORDS: Partial<Record<string, string>> = {\n" + rows + "}\n"
)
print(f"{len(WORDS)} written, {len(words)} with copies")
