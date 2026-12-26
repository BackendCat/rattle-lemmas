# Search phrases

Use either phrase with `find`. The result gives the import. The two phrases are
search terms. Read the last column for the conditions, then use `show`
with the result id for the exact type.

Counts and indices are natural numbers. Indices start at zero. A byte
list here can hold arbitrary natural numbers. A cursor is a split of a
list. Map results describe a single lookup at a natural key with an
optional value. They do not assume a particular data structure.

For mapping over an appended singleton, use `std.List.map-append`
with `[ x ]` as the last list.

## Bytes

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `low_bytes` | truncate little endian | low bytes unchanged by width modulus | Reducing a number modulo `256 ^ count` leaves its `count` little-endian bytes unchanged. |
| `one-number` | little endian injective | equal encodings of bounded numbers | Equal little-endian encodings imply equality when both numbers are below `256 ^ width`. |
| `of_bytes-append` | decode concatenated little endian | join low and high bytes | Decoding joined lists gives the front value plus the back value times `256 ^ length front`. |
| `length_bytes` | encode bit length | big endian byte count times eight | Eight big-endian bytes encode the same bit count before and after reducing `count * 8` modulo `2 ^ 64`. |
| `of_little_endian-mod` | decode truncated little endian | little endian round trip modulo | Reading back a little-endian encoding gives the input modulo `256 ^ width`. |
| `big_endian-injective` | big endian injective | recover bounded number from equal bytes | Equal big-endian encodings imply equality when both numbers are below `256 ^ width`. |
| `of_little_endian-snoc` | little endian append byte | decode pushed high byte | Appending `b` adds `256 ^ length xs * b` to the decoded value. |
| `same_low_bytes` | little endian residues agree | equal low bytes modulo | Equal residues modulo `256 ^ width` give equal little-endian encodings. |
| `same_residue` | equal little endian implies congruent | recover low part | Equal little-endian encodings give equal residues modulo `256 ^ width`. |
| `zero_prefix` | skip low zero bytes | little endian shift by whole bytes | Prepending `n` zeros multiplies the little-endian value by `256 ^ n`. |
| `padded` | pad partial block | decode marker followed by zeros | If the input is shorter than the width, appending a marker and filling the remaining space with zeros decodes like appending the marker alone. |

## Cursor

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `shorter` | nonempty prefix leaves shorter tail | tail shorter after delimiter | Removing a prefix with at least one item leaves a strictly shorter suffix. |
| `in_parts` | reassemble two parsed fields | header body trailer | A header and two more pieces obtained by successive take and drop operations join back to the input. |
| `drop-too-few` | skip beyond pushed item | dropped suffix still empty | If the skip exceeds the original length, appending one more item leaves the result of dropping that many unchanged. |
| `progress` | drop shortens nonempty input | positive consumption shortens input | Dropping a positive count from a nonempty list strictly decreases its length. |
| `accounted` | parse remaining length | consumed plus remaining | When the count fits, it and the length left after dropping it sum to the original length. |
| `consumed` | measure parser consumption | recover cursor from suffix length | In a split, the total length minus the suffix length is the prefix length. |
| `remaining` | cursor from split | recover unparsed suffix | In a split, dropping the difference in total and suffix lengths gives the suffix. |
| `parsed` | recover consumed prefix | take everything except remainder | In a split, taking the difference in total and suffix lengths gives the prefix. |
| `sequence` | compose parser steps | join two consumed prefixes | Two successive splits give a split at the concatenation of the two prefixes. |
| `advance` | parser suffix transitive | sequential cursor advance | Dropping the sum of two counts gives the same remainder as the two successive drops. |
| `fits_after` | second field fits | bounds after parsing header | If the sum fits, the second count fits after dropping the first. |
| `total_fits` | combine parser bounds | total consumed within input | If the first count fits and the second fits the remainder, their sum fits the input. |
| `exhausted` | parse up to end | two drops reach or pass end | Two drops whose sum reaches or exceeds the input length leave an empty list. |
| `unique_offset` | unique in bounds parser offset | equal suffixes determine bounded offsets | Equal suffixes imply equal offsets when both offsets are at most the input length. |

## Frames

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `just_one` | singleton from read | parse one item exactly | A successful read at zero determines the whole list if its length is one. |
| `just_two` | pair from reads | parse two items exactly | Successful reads at zero and one determine the whole list if its length is two. |
| `first_three` | read three items | split three byte prefix | Three successful initial reads followed by the suffix after three items reconstruct the list. |
| `first_four` | read four items | split four byte prefix | Four successful initial reads followed by the suffix after four items reconstruct the list. |
| `pushed_apart` | cancel last element | snoc injective | Equal lists built by appending one element have equal prefixes and equal last elements. |
| `around_one` | split around index | decompose successful lookup | A successful read splits a list into the preceding prefix, that item and the following suffix. |
| `front_only` | read in prefix implies original | lift successful take lookup | A successful read in a taken prefix returns the same item in the original list. |
| `front_of` | compare prefixes | shorter prefix of equal concatenations | Of two prefixes in splits of the same list, the shorter or equal one is a prefix of the other. |
| `between` | extract middle slice | take after dropping header | Dropping the front length then taking the middle length extracts the middle of three joined lists. |
| `cut-front` | split known prefix | take and drop header | Given the front length of a split, take and drop recover both pieces. |
| `middle` | drop from prefix | extract field between offsets | Taking through the exclusive end then dropping the start recovers the middle of a known split. |
| `cut-last` | split known suffix | cut off trailer | Given the suffix length of a split, take and drop at total length minus that count recover both pieces. |
| `first_two` | parse first pair | split two byte prefix | Two successful initial reads followed by the suffix after two items reconstruct the list. |
| `just_three` | parse triple exactly | three element list from reads | Three successful initial reads determine the whole list if its length is three. |
| `at_drop` | read after advancing cursor | lookup shifted index | For `k <= i`, reading at `i - k` after dropping `k` agrees with the optional read at `i`. |
| `read_field` | read within parsed field | lookup in known slice | If the suffix at `at` starts with a field and `i` lies inside it, reading at `at + i` agrees with reading the field at `i`. |

## Grid

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `same_place` | flat index injective | same row and column | Equal row-major offsets with both columns below the width have equal coordinates. |
| `in_list` | row major index in bounds | row major offset below area | A column and row within bounds give an offset below width times height. |
| `read_back` | read after grid update | matrix write preserves other cells | With exactly the grid area in cells, an in-bounds write changes the read to the new value at that cell and preserves other reads with a valid column. |
| `outside_row` | row outside grid | table lookup past end | With at most the grid area in cells, a read at or beyond the row count returns the default. |

## Loops

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `zip-next` | advance zipped prefix | zip two buffers one step | At an index valid in both lists, extending both prefixes appends the combined pair to their zip. |
| `get_or-zip` | read zipped list | lookup pairwise result | At an index valid in both lists, reading the zip gives the function applied to the two reads. |
| `map-next` | extend mapped prefix | map one more item | At a valid index, extending the input prefix appends the next mapped item to the mapped prefix. |
| `zip-fill` | zip fill loop invariant | write next pairwise result | Given a zipped prefix, two successful next reads and space, writing the combined value extends that prefix by one. |
| `zip-update` | in place zip invariant | update prefix preserve tail | With a zipped prefix and untouched suffix, combining two successful next reads in place extends the zipped prefix and keeps the rest untouched. |
| `map-fill` | map fill loop invariant | write next mapped item | Given a mapped prefix, a successful next read and space, writing its mapped value extends that prefix by one. |

## Maps

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `lookup_put` | map lookup after insert | read updated key | At the updated key the conditional returns the new optional value. |
| `lookup_other` | map update preserves other keys | lookup at distinct key after update | At a different key the conditional returns the old lookup. |
| `put_commute` | map updates commute | swap distinct key writes | At any query key, updates to two distinct keys give the same value in either order. |
| `put_same` | map update no change | put existing value | Writing the old lookup back at its key leaves the result at any query key unchanged. |
| `put_source` | invert lookup after insert | trace successful map read | A successful lookup after an update comes from the new value at the same key or the old value at a different key. |
| `delete_source` | delete cannot add key | successful lookup after remove | A successful lookup after deletion must be at a different key and have the old value. |

## Radix

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `sub_mod` | subtract reduced operand after adding modulus | replace subtraction by addition modulo | For positive `m`, subtracting `B % m` from `A + m` gives the same residue as adding `(m - 1) * B` to `A`. |
| `carry_step` | advance base conversion | preserve carry invariant | Given the digit sum and prior carry equation, splitting the sum into a digit and carry preserves the weighted value. |
| `double-add` | double and add modulo | binary multiply step | Doubling the reduced product then adding the chosen multiple of `x` gives `x * (2 * high + chosen)` modulo `m`. |
| `cong-lin` | linear combination modulo | substitute congruent operands | Replacing both inputs by numbers of equal respective residues preserves the residue of `A + c * B`. |
| `below_or_one` | quotient at most one | single reduction suffices | A number below twice the modulus is below the modulus or has quotient one. |
| `xor_of_ones` | xor cancels top bit | equal leading ones | If both quotients by `2 ^ n` are one, the XOR is below `2 ^ n`. |
| `xor_of_one` | xor preserves top bit | xor smaller operand | If the first quotient by `2 ^ n` is one and the second input is below that power, the XOR has quotient one. |
| `mod-two-pow-suc` | split low bits | remainder modulo next power of two | The low bit plus twice the low `n` bits of the half gives the low `n + 1` bits. |
| `bit0` | low bit test | parity as boolean | The test of bit zero agrees with testing that the remainder modulo two is nonzero. |
| `comparison_step` | accumulate xor differences | compare buffers one byte at a time | If zero marks equal prefixes exactly and both next reads succeed, OR with their XOR tests equality of the extended prefixes. |

## Reads

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `joined` | reassemble parsed sections | head and two cuts | Given a first read and `1 <= a <= b`, the first item, slices from one to `a` and `a` to `b`, and the suffix from `b` reconstruct the list. |
| `eight-read` | read eight adjacent bytes | assemble eight element slice | Eight successful consecutive reads give exactly the eight-item slice at the first offset. |

## Sorted

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `unique_index` | strictly increasing keys are unique | equal keys in strictly sorted range | For strictly increasing keys below `n`, equal keys at two indices below `n` imply equal indices. |
| `exclude_left` | sorted search discard left | smaller pivot excludes prefix | For strictly increasing keys, a target above an in-range pivot key cannot occur at or before the pivot. |
| `exclude_right` | sorted search discard right | larger pivot excludes suffix | For strictly increasing keys, a target below the pivot key cannot occur at any in-range index at or after the pivot. |
| `gap_absent` | binary search insertion gap | missing strictly between increasing keys | For keys strictly increasing below `n`, a target strictly between keys at `i` and `i + 1` with `i < n` is absent below `n`. |
| `sorted_take` | strictly sorted prefix | take preserves key order | Taking a prefix preserves strict increase of keys. |
| `sorted_drop` | strictly sorted suffix | drop preserves key order | Dropping a prefix preserves strict increase of keys. |
| `sorted_append` | join sorted lists | ordered concatenation with separated keys | Joining two strictly increasing lists preserves strict order if every left key is below every right key. |

## Tables

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `filled-next` | extend lookup table | maintain filled prefix | If earlier reads match the specification, writing its next value in bounds makes reads through that index match. |
| `filled-zip` | filled zip equals result | finish pairwise loop | For three equal lengths, pointwise agreement with combined reads makes the result the zip of the inputs. |
| `filled-map` | finish map loop | table equals mapped input | For equal lengths, pointwise agreement with mapped reads makes the result the map of the input. |
| `prefix_ext` | table equality through index | same reads give equal prefixes | If both lists have at least `n` items and reads below `n` agree, their first `n` items agree. |
| `prefix_read` | prefix invariant implies read | compare partial tables | If taking `n` gives equal lists, reads below `n` agree even when both return the default. |
| `copy_step` | copy loop step | extend matching buffer prefix | Given matching prefixes and a next item on each side, copying that item extends agreement by one. |
| `read_first` | two writes preserve first | read previous table update | An in-range write followed by a write at a different index still reads back the first value at its index. |
| `read_other` | two writes preserve unrelated entry | table frame condition | Reading at an index distinct from both write indices gives the original read. |

## Windows

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `set_behind` | write at start of suffix | update at join | Writing at the length of the front in a concatenation is the same as updating index zero of the back before joining. |
| `window_length` | slice length in bounds | exact window size | The slice from `i` of size `n` has length `n` when `i + n` fits. |
| `window_read` | read relative offset | index within slice | For `j < n`, reading slice index `j` agrees with reading original index `i + j` using the same default. |
| `window_nested` | slice of slice | nested window fits | If `j + k <= n`, slicing `k` items from `j` inside the window starting at `i` agrees with slicing from `i + j`. |
| `window_split` | split buffer around window | prefix field suffix | The prefix, window and suffix after its requested end reconstruct the list even when the window is short. |
| `write_before` | slice unaffected by earlier write | store before range | A write before the window leaves the window unchanged. |
| `write_after` | slice unaffected by later write | store after range | A write at or beyond the exclusive end leaves the window unchanged. |
| `prefix_window` | equal prefixes imply equal slice | slice within equal prefixes | Equal prefixes taken through the requested end give equal windows. |
| `append_after` | extend buffer without changing slice | append outside window | Appending any suffix preserves a window that fits the original list. |
| `split_equal` | split equal joins at equal lengths | split equal appends with native length | If two joins are equal and their front lengths agree, both pairs of pieces agree. |

## Writes

| Lemma | Phrase | Alternative | What it proves |
| --- | --- | --- | --- |
| `write_extend` | write extends known prefix | extend prefix at in bounds index | Given a known prefix and room for one write, the prefix through that write is the known prefix plus the new value. |
| `two_written` | write two consecutive bytes | prefix after adjacent stores | Two consecutive writes that fit give the old prefix followed by both values through the last write. |
| `four_written` | write four adjacent bytes | prefix after four writes | Four consecutive writes that fit give the old prefix followed by all four values through the last write. |
| `eight_written` | write eight adjacent bytes | prefix after eight writes | Eight consecutive writes that fit give the old prefix followed by all eight values through the last write. |
| `placed` | prefix after splicing bytes | prefix after block overwrite | Splicing in bytes after the front gives the prefix `front ++ bytes` through their combined length, even if the list grows. |
| `mark_padding` | set first padding byte | mark replicated suffix | Replacing the first item of nonempty repeated padding leaves the input followed by the marker and the remaining padding. |
