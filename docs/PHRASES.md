# Search phrases

Use either phrase with `find`. The import is shown in the result.

## Bytes

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `low_bytes` | truncate little endian | low bytes unchanged by modulus |
| `one-number` | little endian injective | equal encodings imply same number |
| `of_bytes-append` | decode concatenated little endian | join low and high bytes |
| `length_bytes` | encode bit length | big endian byte count times eight |
| `of_little_endian-mod` | decode truncated little endian | little endian round trip modulo |
| `big_endian-injective` | big endian injective | recover bounded number from equal bytes |
| `of_little_endian-snoc` | little endian append byte | decode pushed high byte |
| `same_low_bytes` | little endian residues agree | equal low bytes modulo |
| `same_residue` | equal little endian implies congruent | recover low part |
| `zero_prefix` | skip low zero bytes | little endian shift by whole bytes |
| `padded` | pad partial block | decode marker followed by zeros |

## Cursor

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `shorter` | parser consumes at least one | tail shorter after delimiter |
| `in_parts` | reassemble two parsed fields | header body trailer |
| `drop-too-few` | skip beyond pushed item | dropped suffix still empty |
| `progress` | parser makes progress | positive consumption shortens input |
| `accounted` | parse remaining length | consumed plus remaining |
| `consumed` | measure parser consumption | recover cursor from suffix length |
| `remaining` | cursor from split | recover unparsed suffix |
| `parsed` | recover consumed prefix | take everything except remainder |
| `sequence` | compose parser steps | join two consumed prefixes |
| `advance` | parser suffix transitive | sequential cursor advance |
| `fits_after` | second field fits | bounds after parsing header |
| `total_fits` | combine parser bounds | total consumed within input |
| `exhausted` | parse up to end | exact consumption leaves nothing |
| `unique_offset` | unique parser offset | equal remainders determine cursor |

## Frames

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `just_one` | singleton from read | parse one item exactly |
| `just_two` | pair from reads | parse two items exactly |
| `first_three` | read three items | split three byte prefix |
| `first_four` | read four items | split four byte prefix |
| `pushed_apart` | cancel last element | snoc injective |
| `around_one` | split around index | decompose successful lookup |
| `front_only` | read in prefix implies original | lift successful take lookup |
| `front_of` | compare prefixes | shorter prefix of equal concatenations |
| `between` | extract middle slice | take after dropping header |
| `cut-front` | split known prefix | take and drop header |
| `middle` | drop from prefix | extract field between offsets |
| `cut-last` | split known suffix | cut off trailer |
| `first_two` | parse first pair | split two byte prefix |
| `just_three` | parse triple exactly | three element list from reads |
| `at_drop` | read after advancing cursor | lookup shifted index |
| `read_field` | read within parsed field | lookup in known slice |

## Grid

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `same_place` | flat index injective | same row and column |
| `in_list` | row major index in bounds | grid fits flat array |
| `read_back` | read after grid update | matrix write preserves other cells |
| `outside_row` | row outside grid | table lookup past end |

## Loops

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `zip-next` | advance zipped prefix | zip two buffers one step |
| `get_or-zip` | read zipped list | lookup pairwise result |
| `map-next` | extend mapped prefix | map one more item |
| `zip-fill` | zip fill loop invariant | write next pairwise result |
| `zip-update` | in place zip invariant | update prefix preserve tail |
| `map-fill` | map fill loop invariant | write next mapped item |
| `map-pushed` | map after push | map snoc |

## Maps

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `lookup_put` | map lookup after insert | read updated key |
| `lookup_other` | map update preserves other keys | lookup after unrelated delete |
| `put_twice` | last write wins | second map update shadows first |
| `put_commute` | map updates commute | swap distinct key writes |
| `put_same` | map update no change | put existing value |
| `put_source` | invert lookup after insert | trace successful map read |
| `delete_source` | delete cannot add key | successful lookup after remove |
| `merge_put` | merge map updates | distribute pointwise join over shared key |

## Radix

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `sub_mod` | modular subtraction without underflow | replace subtraction by addition modulo |
| `carry_step` | advance base conversion | preserve carry invariant |
| `double-add` | double and add modulo | binary multiply step |
| `cong-lin` | linear combination modulo | substitute congruent operands |
| `below_or_one` | quotient at most one | single reduction suffices |
| `xor_of_ones` | xor cancels top bit | equal leading ones |
| `xor_of_one` | xor preserves top bit | xor smaller operand |
| `mod-two-pow-suc` | split low bits | remainder modulo next power of two |
| `bit0` | low bit test | parity as boolean |
| `comparison_step` | accumulate xor differences | compare buffers one byte at a time |

## Reads

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `joined` | reassemble parsed sections | head and two cuts |
| `eight-read` | read eight adjacent bytes | assemble eight element slice |

## Sorted

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `unique_index` | sorted keys unique | equal keys imply same index |
| `exclude_left` | sorted search discard left | smaller pivot excludes prefix |
| `exclude_right` | sorted search discard right | larger pivot excludes suffix |
| `gap_absent` | binary search insertion gap | absent between neighbors |
| `sorted_take` | strictly sorted prefix | take preserves key order |
| `sorted_drop` | strictly sorted suffix | drop preserves key order |
| `sorted_append` | join sorted lists | ordered concatenation with separated keys |

## Tables

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `filled-next` | extend lookup table | maintain filled prefix |
| `filled-zip` | filled zip equals result | finish pairwise loop |
| `filled-map` | finish map loop | table equals mapped input |
| `prefix_ext` | table equality through index | same reads give equal prefixes |
| `prefix_read` | prefix invariant implies read | compare partial tables |
| `copy_step` | copy loop step | extend matching buffer prefix |
| `read_first` | two writes preserve first | read previous table update |
| `read_other` | two writes preserve unrelated entry | table frame condition |

## Windows

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `set_behind` | write at start of suffix | update at join |
| `window_length` | slice length in bounds | exact window size |
| `window_read` | read relative offset | index within slice |
| `window_nested` | slice of slice | nested window fits |
| `window_split` | split buffer around window | prefix field suffix |
| `write_before` | slice unaffected by earlier write | store before range |
| `write_after` | slice unaffected by later write | store after range |
| `prefix_window` | equal prefixes imply equal slice | window determined by prefix |
| `append_after` | extend buffer without changing slice | append outside window |
| `split_equal` | cancel equal length prefixes | split equal appends with native length |

## Writes

| Lemma | Phrase | Alternative |
| --- | --- | --- |
| `write_extend` | write extends known prefix | append item by updating buffer |
| `two_written` | write two consecutive bytes | prefix after adjacent stores |
| `four_written` | write four adjacent bytes | prefix after four writes |
| `eight_written` | write eight adjacent bytes | prefix after eight writes |
| `placed` | replace middle of buffer | prefix after block overwrite |
| `mark_padding` | set first padding byte | mark replicated suffix |
