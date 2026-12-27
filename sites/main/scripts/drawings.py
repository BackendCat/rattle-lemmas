"""Draws lemmas about lists and logic as beads and writes config/drawings.ts.

    python3 scripts/drawings.py

Nothing is drawn by hand or guessed. A statement is read, a small example is
picked that meets its premises, and both sides are computed. The drawing shows
that example. A statement the script cannot read, or whose sides come out
different, gets no drawing. Run `pnpm data` first: the statements come
from its index.
"""

import gzip
import itertools
import json
import operator
import re
from pathlib import Path

MAIN = Path(__file__).resolve().parent.parent
INDEX = MAIN.parent / "shared/data/data/index.jsonl.gz"
OUT = MAIN / "src/entities/lemma/config/drawings.ts"
MAX_BEADS = 6
MAX_CASES = 4000
LETTERS = "abcdefgh"
# An element that is not in the list yet.
NEWCOMERS = "zyw"


class NoPicture(Exception):
    """The statement cannot be read or shown."""


# ---- reading a statement ----

TOKEN = re.compile(r"\s+|\u2237|\+\+|&&|\|\||==|[()\[\]{},]|[^\s()\[\]{},]+")
CLOSING = {")", "]", "}", "{", ","}
# How tightly an operator binds, and whether it groups to the right.
OPERATORS = {
    "\u228e": (0, True),
    "\u00d7": (0.5, True),
    "\u2261": (1, False),
    "||": (2, True),
    "&&": (3, True),
    "<": (4, False),
    "\u2264": (4, False),
    "==": (4, False),
    "++": (5, True),
    "++\u1d38": (5, True),
    "\u2237": (5, True),
    "+": (6, False),
    "-": (6, False),
    "*": (7, False),
}


def parse(text):
    """A tree of ("int", n), ("var", name), ("list", items),
    ("app", function, arguments) and ("bin", sign, left, right)."""
    # The empty string ends the tokens, so looking ahead is always safe.
    tokens = [token for token in TOKEN.findall(text) if token.strip()] + [""]
    at = 0

    def take():
        nonlocal at
        at += 1
        return tokens[at - 1]

    def expect(token):
        if take() != token:
            raise NoPicture(f"no {token}")

    def atom():
        token = take()
        if token == "(":
            inner = expression()
            expect(")")
            return inner
        if token == "[":
            items = []
            while tokens[at] != "]":
                if items:
                    expect(",")
                items.append(expression())
            expect("]")
            return ("list", items)
        if not token or token in OPERATORS or token in CLOSING:
            raise NoPicture(f"unexpected {token}")
        return ("int", int(token)) if token.isdigit() else ("var", token)

    def application():
        function, arguments = atom(), []
        while tokens[at] and tokens[at] not in OPERATORS and tokens[at] not in CLOSING:
            arguments.append(atom())
        return ("app", function, arguments) if arguments else function

    def expression(tightness=-1):
        left = application()
        while tokens[at] in OPERATORS and OPERATORS[tokens[at]][0] >= tightness:
            sign = take()
            level, to_the_right = OPERATORS[sign]
            right = expression(level if to_the_right else level + 0.1)
            left = ("bin", sign, left, right)
        return left

    tree = expression()
    expect("")
    return tree


def split(statement):
    """The parts between the outer arrows; the last one is the conclusion."""
    parts, depth = [""], 0
    for letter in statement:
        depth += (letter in "({[\u2983") - (letter in ")}]\u2984")
        if letter == "\u2192" and depth == 0:
            parts.append("")
        else:
            parts[-1] += letter
    return [part.strip() for part in parts]


TYPED_GROUP = re.compile(r"[({]([^(){}:]+) : ((?:[^(){}]|\([^()]*\))+)[)}]")
UNTYPED_GROUP = re.compile(r"\{[^(){}:]+\}")


def binders(statement):
    """The named variables with their types, and the premises without a name."""
    variables, premises = [], []
    for part in split(statement)[:-1]:
        rest = part
        while group := TYPED_GROUP.match(rest) or UNTYPED_GROUP.match(rest):
            if group.re is TYPED_GROUP:
                names, kind = group.groups()
                variables += [(name, kind.strip()) for name in names.split()]
            rest = rest[group.end() :].strip()
        if rest:
            premises.append(rest)
    return variables, premises


# ---- computing it ----


def as_list(value):
    if not isinstance(value, list):
        raise NoPicture("not a list")
    return value


def lookup(items, index):
    return ("some", items[index]) if index < len(items) else NONE


def replace(items, index, value):
    return [value if at == index else item for at, item in enumerate(as_list(items))]


NONE = ("none",)
# The number of arguments and what they give.
FUNCTIONS = {
    "take": (2, lambda count, items: as_list(items)[:count]),
    "drop": (2, lambda count, items: as_list(items)[count:]),
    "reverse": (1, lambda items: as_list(items)[::-1]),
    "length": (1, lambda items: len(as_list(items))),
    "replicate": (2, lambda count, item: [item] * count),
    "get_elem?": (2, lambda items, index: lookup(as_list(items), index)),
    "get_elem": (3, lambda items, index, _proof: as_list(items)[index]),
    "get_or": (3, lambda items, index, default: [*items[index:], default][0]),
    "set": (3, replace),
    "map": (2, lambda function, items: [function(item) for item in as_list(items)]),
    "concat": (1, lambda lists: [item for items in lists for item in as_list(items)]),
    "singleton": (1, lambda item: [item]),
    "some": (1, lambda item: ("some", item)),
    "Some": (1, lambda item: ("some", item)),
    "suc": (1, lambda number: number + 1),
    "min": (2, min),
    "max": (2, max),
    "not": (1, lambda value: not value),
}
CONSTANTS = {
    "none": NONE,
    "None": NONE,
    "true": True,
    "false": False,
    "zero": 0,
    "one": 1,
}
ARITHMETIC = {
    "<": operator.lt,
    "\u2264": operator.le,
    "+": operator.add,
    "-": lambda left, right: max(0, left - right),
    "*": operator.mul,
}


def evaluate(tree, scope):
    match tree:
        case ("int", number):
            return number
        case ("list", items):
            return [evaluate(item, scope) for item in items]
        case ("var", name) if name in scope:
            return scope[name]
        case ("var", name) if short_name(name) in CONSTANTS:
            return CONSTANTS[short_name(name)]
        case ("app", function, arguments):
            return apply(function, [evaluate(item, scope) for item in arguments], scope)
        case ("bin", sign, left, right):
            return combine(sign, evaluate(left, scope), evaluate(right, scope))
        case _:
            raise NoPicture(f"unknown {tree}")


def short_name(name):
    return name.split(".")[-1]


def apply(function, values, scope):
    if function[0] == "var" and function[1] not in scope:
        count, compute = FUNCTIONS.get(short_name(function[1]), (None, None))
    else:
        count, compute = 1, evaluate(function, scope)
    if len(values) != count or not callable(compute):
        raise NoPicture(f"cannot call {function}")
    return compute(*values)


def combine(sign, left, right):
    if sign in ("\u2261", "=="):
        return left == right
    if sign in ("\u00d7", "&&"):
        return left and right
    if sign in ("\u228e", "||"):
        return left or right
    if sign in ("++", "++\u1d38"):
        return as_list(left) + as_list(right)
    if sign == "\u2237":
        return [left, *as_list(right)]
    if type(left) is not int or type(right) is not int:
        raise NoPicture("not numbers")
    return ARITHMETIC[sign](left, right)


# ---- lists ----


def example(statement):
    """The best example of an equation, or NoPicture. Every case tried must hold."""
    variables, premises = binders(statement)
    conclusion = parse(split(statement)[-1])
    if conclusion[0] != "bin" or conclusion[1] not in ("\u2261", "<", "\u2264"):
        raise NoPicture("no equation")
    types = {name for name, kind in variables if kind.startswith("Type")}
    lists = sum(kind.startswith("List") for _, kind in variables)
    strangers = 0
    size = {1: 5, 2: 3}.get(lists, 2)
    checks, names, choices, used, proofs = [], [], [], 0, {}
    for name, kind in variables:
        if kind.startswith("Type"):
            continue
        if kind.startswith("List") and "List" not in kind[4:]:
            count = size if used == 0 else 2
            full = list(LETTERS[used : used + count])
            used += count
            choices.append([full, full[:1], []])
        elif kind in ("\u2115", "Nat"):
            choices.append([2, 3, 1, 4, 5, 0, 6])
        elif kind in types:
            choices.append([NEWCOMERS[strangers % 3], *LETTERS[:5]])
            strangers += 1
        elif re.fullmatch(r"\w+ \u2192 \w+", kind) and "Bool" not in kind:
            choices.append([lambda x, f=name: f"{f} {x}"])
        elif re.search("[<\u2264\u2261]", kind):
            checks.append(parse(kind))
            proofs[name] = True
            continue
        else:
            raise NoPicture("type " + kind)
        names.append(name)
    checks += [parse(premise) for premise in premises]
    best, best_score = None, 0
    for values in itertools.islice(itertools.product(*choices), MAX_CASES):
        scope = {**dict(zip(names, values)), **proofs}
        if not all(evaluate(check, scope) is True for check in checks):
            continue
        left = evaluate(conclusion[2], scope)
        if evaluate(conclusion, scope) is not True:
            raise NoPicture("SIDES DIFFER")
        picture = draw(conclusion, scope, left)
        score = rate(picture, scope) if picture else 0
        if score > best_score:
            best, best_score = (picture, scope, conclusion), score
    if not best:
        raise NoPicture("nothing to see")
    return best


def source(e, scope):
    """The list a side starts from, before it is cut, turned or changed."""
    kind = e[0]
    if kind == "app" and e[1][0] == "var":
        name = e[1][1].split(".")[-1]
        at = {
            "take": 1,
            "drop": 1,
            "map": 1,
            "reverse": 0,
            "set": 0,
            "get_elem?": 0,
            "get_or": 0,
            "get_elem": 0,
            "length": 0,
        }.get(name)
        if name in ("some", "Some"):
            return source(e[2][0], scope)
        if at is not None and at < len(e[2]):
            if name == "length":
                return evaluate(e[2][at], scope)
            return source(e[2][at], scope)
    if kind == "bin" and e[1] in ("++", "++\u1d38"):
        one, other = source(e[2], scope), source(e[3], scope)
        return one if one == other else one + other
    if kind == "bin" and e[1] == "\u2237":
        rest = source(e[3], scope)
        head = evaluate(e[2], scope)
        return rest if head in rest else [head, *rest]
    value = evaluate(e, scope)
    if not isinstance(value, list):
        raise NoPicture("no source")
    return value


def drawn_side(conclusion, scope):
    _, _, left, right = conclusion
    first, second = (left, right) if left[0] in ("app", "bin") else (right, left)
    try:
        source(first, scope)
        return first
    except NoPicture:
        return second


def draw(conclusion, scope, result):
    _, _, left, right = conclusion
    side = drawn_side(conclusion, scope)
    start = source(side, scope)
    if not start or not all(isinstance(x, str) for x in start):
        return None
    if len(set(start)) not in (1, len(start)) or len(start) > MAX_BEADS:
        return None
    if conclusion[1] != "\u2261":
        if "length" not in (head(left), head(right)):
            return None
        numbers = f"{evaluate(left, scope)} {conclusion[1]} {evaluate(right, scope)}"
        return [("+", x) for x in start], [("", numbers)]
    if type(result) is int:
        if "length" not in (head(left), head(right)):
            return None
        return [("+", x) for x in start], [("", str(result))]
    if isinstance(result, tuple) and result[0] == "some":
        result = [result[1]]
    if isinstance(result, str):
        result = [result]
    if (
        not isinstance(result, list)
        or len(start) > MAX_BEADS
        or len(result) > MAX_BEADS
    ):
        return None
    if not all(isinstance(x, str) for x in result):
        return None
    if not result:
        return [("-", x) for x in start], [("", "[ ]")]
    kept = {x.split(" ")[-1] for x in result}
    before = [("+" if x.split(" ")[-1] in kept else "", x) for x in start]
    known = {x.split(" ")[-1] for x in start}
    after = [("+" if x.split(" ")[-1] in known else "*", x) for x in result]
    if before == after and head(side) not in ("take", "drop", "set"):
        return None
    return before, after


def head(e):
    return e[1][1].split(".")[-1] if e[0] == "app" and e[1][0] == "var" else None


def rate(picture, scope):
    before, after = picture
    numbers = [v for v in scope.values() if type(v) is int]
    score = 10
    score += 6 if after != [("", "[ ]")] else 0
    score += 3 if len(before) >= 3 else 0
    score += 3 if any(t == "" for t, _ in before) else 0
    score += 2 if len(after) > 1 else 0
    score -= sum(n == 0 for n in numbers) * 3
    score -= (len(numbers) - len(set(numbers))) * 2
    score -= sum(n > len(before) for n in numbers)
    score -= sum(numbers) / 100
    return score


def spell(statement, scope, conclusion):
    """The drawn side with the example written in: `take 2 abcde`."""
    text = split(statement)[-1]
    if conclusion[1] == "\u2261":
        depth, at = 0, None
        tokens = TOKEN.findall(text)
        for index, token in enumerate(tokens):
            depth += (token in "([{") - (token in ")]}")
            if token == "\u2261" and depth == 0:
                at = index
        left, right = "".join(tokens[:at]), "".join(tokens[at + 1 :])
        text = left if drawn_side(conclusion, scope) is conclusion[2] else right

    def write(token):
        value = scope.get(token)
        if isinstance(value, list):
            return "".join(value) or "[]"
        return token if value is None or callable(value) else str(value)

    text = " ".join("".join(map(write, TOKEN.findall(text))).split())
    return text if len(text) <= 48 else ""


# ---- logic ----

SIGNS = {"&&", "||"}


def logic(statement):
    variables, premises = binders(statement)
    if not variables or any(kind != "Bool" for _, kind in variables):
        raise NoPicture("not logic")
    # A logic drawing requires the whole truth table.
    if len(variables) >= MAX_CASES.bit_length():
        raise NoPicture("too many truth assignments")
    names = [name for name, _ in variables]
    given = [parse(p) for p in premises]
    wanted = parse(split(statement)[-1])
    held = 0
    for values in itertools.product([True, False], repeat=len(names)):
        scope = dict(zip(names, values))
        if all(evaluate(p, scope) is True for p in given):
            held += 1
            if evaluate(wanted, scope) is not True:
                raise NoPicture("SIDES DIFFER")
    if not held:
        raise NoPicture("no example")
    if not given and wanted[1] == "\u228e" and len(names) == 1:
        before, after, sign = names, claims(wanted), "\u22a2"
    elif given:
        before = [x for p in given for x in claim(p)]
        after, sign = claims(wanted), "\u22a2"
    elif wanted[1] == "\u2261":
        before, after, sign = chain(wanted[2]), chain(wanted[3]), "\u2261"
    else:
        raise NoPicture("shape")
    if max(len(before), len(after)) > 7:
        raise NoPicture("long")
    if before == after:
        raise NoPicture("nothing to see")
    quiet = SIGNS | {"not", "or", "true", "false"}
    tone = lambda x: ("", x) if x in quiet else ("+", x)
    return [tone(x) for x in before], [tone(x) for x in after], sign


def claims(e):
    if e[0] == "bin" and e[1] == "\u00d7":
        return claims(e[2]) + claims(e[3])
    if e[0] == "bin" and e[1] == "\u228e":
        return claims(e[2]) + ["or"] + claims(e[3])
    return claim(e)


def claim(e):
    """`x = true` is drawn as x itself, `x = false` as not x."""
    if (
        e[0] == "bin"
        and e[1] == "\u2261"
        and e[2][0] == "var"
        and e[3] == ("var", "false")
    ):
        return ["not", e[2][1]]
    if e[0] != "bin" or e[1] != "\u2261" or e[3] != ("var", "true"):
        raise NoPicture("shape")
    return chain(e[2])


def chain(e):
    if e[0] == "var":
        return [e[1]]
    if e[0] == "app" and e[1] == ("var", "not") and e[2][0][0] == "var":
        return ["not", e[2][0][1]]
    if e[0] == "bin" and e[1] in SIGNS:
        for side in (e[2], e[3]):
            if side[0] == "bin" and side[1] != e[1]:
                raise NoPicture("needs brackets")
        return chain(e[2]) + [e[1]] + chain(e[3])
    raise NoPicture("shape")


# ---- the file ----


def encode(beads):
    return ",".join(tone + label for tone, label in beads)


def main():
    with gzip.open(INDEX, "rt") as text:
        next(text)  # the header
        cards = [json.loads(line) for line in text]
    lines, differ = {}, []
    for card in cards:
        statement = card["statement"]
        if not statement:
            continue
        try:
            before, after, sign = logic(statement)
            lines[card["id"]] = "|".join([encode(before), encode(after), sign, ""])
            continue
        except NoPicture as reason:
            if str(reason) == "SIDES DIFFER":
                differ.append(card["id"])
                continue
        except (IndexError, TypeError, ValueError):
            pass
        try:
            picture, scope, conclusion = example(statement)
        except NoPicture as reason:
            if str(reason) == "SIDES DIFFER":
                differ.append(card["id"])
            continue
        except (IndexError, TypeError, ValueError):
            continue
        before, after = picture
        lines[card["id"]] = "|".join(
            [
                encode(before),
                encode(after),
                "\u2261" if conclusion[1] == "\u2261" else "\u22a2",
                spell(statement, scope, conclusion),
            ]
        )
    body = "".join(
        f"  {json.dumps(k, ensure_ascii=False)}:\n    {json.dumps(v, ensure_ascii=False)},\n"
        for k, v in sorted(lines.items())
    )
    OUT.write_text(
        "// Written by scripts/drawings.py, which computes each example from the\n"
        "// statement: before|after|sign|example. A sign before a label is its tone.\n"
        "export const DRAWINGS: Record<string, string> = {\n" + body + "}\n"
    )
    print(
        len(lines),
        "drawings;",
        len(differ),
        "left out because the sides differ",
        differ[:5],
    )


if __name__ == "__main__":
    main()
