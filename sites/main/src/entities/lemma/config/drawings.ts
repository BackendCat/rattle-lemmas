// Written by scripts/drawings.py, which computes each example from the
// statement: before|after|sign|example. A sign before a label is its tone.
export const DRAWINGS: Record<string, string> = {
  "Rattle.alloc.crate.proofs.Vec.Copying.takes_none":
    "+a,+b,+c,d,e|+a,+b,+c|≡|abc ++ take 0 de",
  "Rattle.alloc.crate.proofs.Vec.Editing.set_last":
    "+a,+b,+c,+d,+e,z|+a,+b,+c,+d,+e,*y|≡|set (abcde ++ [ z ]) (length abcde) y",
  "Rattle.alloc.crate.proofs.Vec.Gap.take_front":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (abc ++ de)",
  "Rattle.alloc.crate.proofs.Vec.Shifting.decoded_around":
    "+a,b,+c|+decode a,+decode c|≡|map decode (take 1 abc ++ ([] ++ drop 2 abc))",
  "Rattle.alloc.crate.proofs.Vec.Slots.at_last":
    "a,b,c,d,e,+z|+z|≡|get_elem? (abcde ++ [ z ]) 5",
  "Rattle.alloc.crate.proofs.Vec.Slots.set_halves":
    "+a,b,c,+d,+e|+a,*z,*y,+d,+e|≡|set (take 2 abcde) 1 z ++ set (drop 2 abcde) 0 y",
  "Rattle.alloc.crate.proofs.Vec.Slots.set_rest":
    "+a,b,+c,+d,+e|+a,*z,+c,+d,+e|≡|take 1 abcde ++ set (drop 1 abcde) 0 z",
  "Rattle.alloc.specs.Lemmas.Rules.drop_one":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "Rattle.alloc.specs.Lemmas.Rules.next_between":
    "a,+b,+c,d,e|+b,+c|≡|drop 1 (take (suc 2) abcde)",
  "Rattle.alloc.specs.Lemmas.Rules.none_between":
    "-a,-b,-c,-d,-e|[ ]|≡|drop 1 (take 1 abcde)",
  "Rattle.alloc.specs.Lemmas.Rules.one_more_between":
    "a,+b,+c,d,e|+b,+c|≡|drop 1 (take (2 + 1) abcde)",
  "Rattle.alloc.specs.Lemmas.Rules.set_again":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|set abcde 1 b",
  "Rattle.alloc.specs.Lemmas.Rules.set_inserted":
    "+a,+b,+c,+d,+e|+a,*w,+b,+c,+d,+e|≡|set (take 1 abcde ++ a ∷ drop 1 abcde) 1 w",
  "Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found":
    "a,+b,c,d,e|+b|≡|get_or abcde 1 y",
  "Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Power.Powf.not_below":
    "not,+whole,&&,false,&&,+b|false|≡|",
  "Rattle.core.crate.proofs.Numbers.Elementary.Refined.Clear.both_true":
    "+a,&&,+b|+a,+b|⊢|",
  "Rattle.core.crate.proofs.Numbers.Integers.NonZero.Ranges.first_true":
    "+a,&&,+b|+a|⊢|",
  "Rattle.core.crate.proofs.Numbers.Simd.Floats.at_map":
    "a,+b,c,d,e|+f b|≡|get_elem? (map f abcde) 1",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.at_set":
    "a,b,c,d,e|*z|≡|get_elem? (set abcde 1 z) 1",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.earlier_bytes":
    "a,+b,c,d,e,f|+b|≡|take 1 (drop 1 (take 2 ab ++ cd ++ ef))",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.in_first":
    "a,+b,c,d,e|+b|≡|get_elem? (abc ++ de) 1",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.in_front":
    "a,+b,c,d,e|+b|≡|get_elem? (take 2 abcde) 1",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.in_second":
    "a,+d,e|+d|≡|get_elem? (a ++ de) 1",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.is_found":
    "a,+b,c,d,e|+b|≡|some (get_or abcde 1 z)",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.is_past":
    "a,b,c,d,e|*z|≡|get_or abcde 5 z",
  "Rattle.core.crate.proofs.Numbers.Simd.Moves.own_bytes":
    "a,b,+c,+d,e,f|+c,+d|≡|take 2 (drop 1 (take 1 ab ++ cd ++ ef))",
  "Rattle.core.crate.proofs.Numbers.Simd.Shuffles.again":
    "a,+b,c,d,e|+b|≡|get_elem? (abcde ++ abcde) 1",
  "Rattle.core.crate.proofs.Sequences.Array.Answers.at_view":
    "a,+b,c,d,e|+view b|≡|get_elem? (map view abcde) 1",
  "Rattle.core.crate.proofs.Sequences.Slice.Comparing.next_of":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "Rattle.core.crate.proofs.Sequences.Slice.Editing.copy_next":
    "+a,+b,c,d,e|+a,+b|≡|set (take 1 abc ++ drop 1 de) 1 b",
  "Rattle.core.crate.proofs.Sequences.Slice.Editing.copy_one":
    "+a,+b,c,d,e|+a,+b|≡|set (take 1 abc ++ drop 1 de) 1 b",
  "Rattle.core.crate.proofs.Sequences.Slice.Editing.not_yet_copied":
    "a,b,c,d,+e|+e|≡|get_elem? (take 1 abc ++ drop 1 de) 1",
  "Rattle.core.crate.proofs.Sequences.Slice.Filling.doubled":
    "+a,b,c|+a,+a|≡|take (1 + 1) (take 1 abc ++ (take 1 abc ++ []))",
  "Rattle.core.crate.proofs.Sequences.Slice.Filling.more_copies":
    "+z,+z,+z|+z,+z,+z|≡|",
  "Rattle.core.crate.proofs.Sequences.Slice.Filling.one_copy":
    "+a,+b,+c,+d,+e|+a,+a,+b,+c,+d,+e|≡|a ∷ abcde",
  "Rattle.core.crate.proofs.Sequences.Slice.Filling.one_more":
    "+a,b,c,d,e|+a,+a|≡|take (1 + 1) (set abcde 1 a)",
  "Rattle.core.crate.proofs.Sequences.Slice.Jumping.drop_min":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop (min 1 (length abcde)) abcde",
  "Rattle.core.crate.proofs.Sequences.Slice.JumpingMut.in_two":
    "+a,+b,c,+d,+e|+a,+b,+d,+e|≡|take (suc 1 * 1) abc ++ de",
  "Rattle.core.crate.proofs.Sequences.Slice.JumpingMut.take_min":
    "+a,+b,c,d,e|+a,+b|≡|take (min 2 (length abcde)) abcde",
  "Rattle.core.crate.proofs.Sequences.Slice.Reordering.set_after":
    "+a,+b,+c,+d,e|+a,+b,+c,+d,*z|≡|abc ++ set de 1 z",
  "Rattle.core.crate.proofs.Sequences.Slice.Reordering.set_each":
    "+a,+b,c,+d,e|+a,+b,*y,+d,*z|≡|set abc 2 y ++ set de 1 z",
  "Rattle.core.crate.proofs.Sequences.Slice.Reordering.set_in_back":
    "+a,b,+c,+d,+e|+a,*z,+c,+d,+e|≡|take 1 abcde ++ set (drop 1 abcde) 0 z",
  "Rattle.core.crate.proofs.Sequences.Slice.Reordering.set_in_both":
    "+a,b,c,+d,+e|+a,*y,*z,+d,+e|≡|set (take 2 abcde) 1 y ++ set (drop 2 abcde) 0 z",
  "Rattle.core.crate.proofs.Sequences.Slice.Spans.element_after":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "Rattle.core.crate.proofs.Sequences.Slice.Spans.element_before":
    "a,+b,c,d,e|+b|≡|get_elem? (abc ++ de) 1",
  "Rattle.core.crate.proofs.Sequences.Slice.Spans.found_below":
    "+a,+b,+c,+d,+e|1 < 5|⊢|1 < length abcde",
  "Rattle.core.crate.proofs.Sequences.Sort.Lists.at_dropped":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "Rattle.core.crate.proofs.Sequences.Sort.Network.set_in_parts":
    "+a,b,c,+d,+e|+a,*z,*y,+d,+e|≡|set (take 2 abcde) 1 z ++ set (drop 2 abcde) 0 y",
  "Rattle.core.crate.proofs.Sequences.Sort.Unstable.first_set_twice":
    "a,+b,+c,+d,+e|*y,+b,+c,+d,+e|≡|set (set abcde 0 z) 0 y",
  "Rattle.core.crate.proofs.Sequences.TwoWay.Texts.in_drop":
    "a,b,c,+d,e|+d|≡|get_or (drop 2 abcde) 1 0",
  "Rattle.core.crate.proofs.Sequences.TwoWay.Texts.in_take":
    "a,+b,c,d,e|+b|≡|get_or (take 2 abcde) 1 0",
  "Rattle.core.crate.proofs.Traits.InBulk.front_of_front":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (take 3 abcde)",
  "Rattle.core.crate.proofs.Unsafe.Slot.Splicing.at_rear":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "Rattle.core.crate.proofs.Unsafe.Slot.Splicing.front_length":
    "+a,+b,+c|3|≡|length (take 3 abcde)",
  "Rattle.core.crate.proofs.Unsafe.Slot.Splicing.rear_length":
    "+b,+c,+d,+e|4|≡|length (drop 1 abcde)",
  "Rattle.core.crate.proofs.Values.Text.Lines.in_back":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "Rattle.core.crate.proofs.Values.Text.Patterns.length_of_rest":
    "+b,+c,+d,+e|4|≡|length (drop 1 abcde)",
  "Rattle.core.crate.proofs.Values.Text.Split.in_suffix":
    "a,b,c,d,+e|+e|≡|get_elem? (abc ++ de) (length abc + 1)",
  "Rattle.core.crate.proofs.Values.Text.Utf8Automaton.both":
    "+a,&&,+b|+a,+b|⊢|",
  "Rattle.core.crate.proofs.Values.Text.Utf8Automaton.same_byte":
    "a,+b,c,d,e|+b|≡|get_elem? (take 2 abc ++ de) 1",
  "Rattle.core.specs.Derive.Drops.earlier":
    "+one,&&,+other|+one|⊢|",
  "Rattle.core.specs.Derive.Drops.latest":
    "+one,&&,+other|+other|⊢|",
  "Rattle.core.specs.Derive.Shapes.bool_ends":
    "+last,&&,true|+last|≡|",
  "Rattle.core.specs.Lemmas.Lists.at_end":
    "a,b,c,d,e,+z|+z|≡|get_elem? (abcde ++ [ z ]) (length abcde)",
  "Rattle.core.specs.Lemmas.Lists.at_pushed":
    "a,b,c,d,e,+z|+z|≡|get_elem? (abcde ++ [ z ]) 5",
  "Rattle.core.specs.Lemmas.Lists.at_replicate":
    "+z,+z,+z|+z|≡|get_elem? (replicate 3 z) 1",
  "Rattle.core.specs.Lemmas.Lists.before_pushed":
    "+a,+b,+c,d,e|+a,+b,+c|≡|take 3 (abc ++ de)",
  "Rattle.core.specs.Lemmas.Numbers.Simd.map-replicate":
    "+z,+z,+z|+f z,+f z,+f z|≡|map f (replicate 3 z)",
  "Rattle.core.specs.Lemmas.Text.Str.kept_in_front":
    "a,+b,c,d,e|+b|≡|get_elem? (take 2 abcde) 1",
  "Rattle.core.specs.Lemmas.Traits.Hash.both":
    "+a,&&,+b|+a,+b|⊢|",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_back":
    "a,d,+e|+e|≡|get_elem? (a ++ de) 2",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_bound":
    "+a,+b,+c,+d,+e|1 < 5|⊢|1 < length abcde",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_drop":
    "a,+b,c,d,e|+b|≡|get_elem? (drop 1 abcde) 0",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_end":
    "a,b,c,d,e,+z|+z|≡|get_elem? (abcde ++ [ z ]) (length abcde)",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_front":
    "a,+b,c,d,e|+b|≡|get_elem? (abc ++ de) 1",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_reverse":
    "a,+b,c,d,e|+b|≡|get_elem? (reverse abcde) 3",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_set_same":
    "a,b,c,d,e|*z|≡|get_elem? (set abcde 1 z) 1",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.at_take":
    "a,+b,c,d,e|+b|≡|get_elem? (take 2 abcde) 1",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.drop_at":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.drop_next":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.take_at":
    "+a,+b,c,d,e|+a,+b|≡|take (suc 1) abcde",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.take_next":
    "+a,+b,c,d,e|+a,+b|≡|take (1 + 1) abcde",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.take_written":
    "+a,b,c,d,e|+a,*z|≡|take (suc 1) (set abcde 1 z)",
  "Rattle.core.specs.Lemmas.Unsafe.Elements.written_next":
    "+a,b,c,d,e|+a,*z|≡|take (1 + 1) (set abcde 1 z)",
  "Rattle.core.specs.Lemmas.Unsafe.Holes.set_twice":
    "+a,b,+c,+d,+e|+a,*y,+c,+d,+e|≡|set (set abcde 1 z) 1 y",
  "Rattle.heap.crate.proofs.Laws.Lists.length_middle":
    "+a,+b,+c,+z,+d,+e|6|≡|length (abc ++ z ∷ de)",
  "Rattle.heap.crate.proofs.Laws.Lists.map_append":
    "+a,+b,+c,+d,+e|+f a,+f b,+f c,+f d,+f e|≡|map f (abc ++ de)",
  "Rattle.std.crate.proofs.Collections.Deque.Editing.after_set":
    "a,b,+c,+d,+e|+c,+d,+e|≡|drop (1 + 1) (set abcde 1 z)",
  "Rattle.std.crate.proofs.Collections.Deque.Editing.before_set":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (set abcde 3 z)",
  "Rattle.std.crate.proofs.Collections.Deque.Editing.set_again":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|set abcde 1 b",
  "Rattle.std.crate.proofs.Collections.Deque.Lists.at_dropped":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "Rattle.std.crate.proofs.Collections.Deque.Lists.at_first":
    "+z,a,b,c,d,e|+z|≡|get_elem? (z ∷ abcde) 0",
  "Rattle.std.crate.proofs.Collections.Deque.Lists.at_later":
    "z,+a,b,c,d,e|+a|≡|get_elem? (z ∷ abcde) 1",
  "Rattle.std.crate.proofs.Collections.Deque.Lists.at_rest":
    "a,+d,e|+d|≡|get_elem? (a ++ de) 1",
  "Rattle.std.crate.proofs.Collections.Deque.Lists.is_there":
    "+a,+b,+c,+d,+e|5 ≤ 5|⊢|length abcde ≤ 5",
  "Rattle.std.crate.proofs.Collections.HashTable.Retaining.from_here":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "Rattle.std.crate.proofs.Collections.HashTable.Retaining.later_stay":
    "a,b,+c,+d,+e|+c,+d,+e|≡|drop 2 (set abcde 1 z)",
  "Rattle.std.crate.proofs.Collections.KeyRanges.rest_of":
    "-a,-b,-c|[ ]|≡|drop 3 abc",
  "Rattle.std.crate.proofs.Collections.KeyRanges.take_past":
    "+a,+b,+c,+z,+d,e|+a,+b,+c,+z,+d|≡|take (length abc + suc 1) (abc ++ z ∷ de)",
  "Rattle.std.crate.proofs.Collections.KeyRanges.take_within":
    "+a,+b,c,d,e|+a,+b|≡|take (length (take 2 abc)) (abc ++ de)",
  "Rattle.std.crate.proofs.Collections.Ordered.Fallible.set_before_last":
    "+a,b,+c,+d,+e,+z|+a,*y,+c,+d,+e,+z|≡|set (abcde ++ [ z ]) 1 y",
  "Rattle.std.crate.proofs.Collections.Ordered.Lists.set_twice":
    "+a,b,+c,+d,+e|+a,*y,+c,+d,+e|≡|set (set abcde 1 z) 1 y",
  "Rattle.std.crate.proofs.Collections.Ordered.Lists.takes_all":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|take 5 abcde",
  "Rattle.std.crate.proofs.Collections.Ordered.Places.Located.set_past":
    "+a,+d,e|+a,+d,*z|≡|set (a ++ de) 2 z",
  "Rattle.std.crate.proofs.Collections.Ordered.Places.Naming.take_sum":
    "+a,+b,+c,d,e|+a,+b,+c|≡|take 3 abcde",
  "Rattle.std.crate.proofs.Collections.Ordered.Places.Naming.take_take":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (take 3 abcde)",
  "Rattle.std.crate.proofs.Collections.Ordered.Walks.Runs.take_short":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (abc ++ de)",
  "Rattle.std.crate.proofs.Collections.Rows.Shifting.at_dropped":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "Rattle.std.crate.proofs.Collections.Rows.Shifting.in_window":
    "a,b,c,+d,e|+d|≡|get_elem? (take 3 (drop 2 abcde)) 1",
  "Rattle.std.crate.proofs.Collections.Sorted.Sides.none_left":
    "-a,-b,-c,-d,-e|[ ]|≡|drop 5 abcde",
  "Rattle.std.crate.proofs.Collections.Sorted.Sides.one_fewer":
    "a,b,+c,+d,+e|+c,+d,+e|≡|drop (suc 1) abc ++ de",
  "Rattle.std.crate.proofs.Splicing.take_fewer":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (take 3 abcde)",
  "Rattle.std.crate.proofs.System.Fs.Status.take_all":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|take 6 abcde",
  "Rattle.std.crate.proofs.System.Io.Buffers.cut_earlier":
    "a,+b,+c,d,e|+b,+c|≡|drop 1 (take 3 abcde)",
  "Rattle.std.crate.proofs.System.Io.Ending.either_way":
    "+b|not,+b,or,+b|⊢|",
  "Rattle.std.crate.proofs.System.Io.Transfers.length_taken":
    "+a,+b,+c|3|≡|length (take 3 abcde)",
  "Rattle.std.crate.proofs.System.Io.Transfers.taken_twice":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (take 3 abcde)",
  "Rattle.std.crate.proofs.System.Net.Words.drop_none":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|drop 0 abcde",
  "Rattle.std.crate.proofs.System.Vectored.Lists.length_taken":
    "+a,+b,+c|3|≡|length (take 3 abcde)",
  "Rattle.std.crate.proofs.System.Vectored.Lists.take_across":
    "-a,-b,-e,-f|[ ]|≡|take 0 (ab ++ ef)",
  "Rattle.std.crate.proofs.System.Vectored.Lists.takes_all":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|take 5 abcde",
  "Rattle.std.crate.proofs.Text.with_block":
    "+d,+e|+f d,+f e|≡|([] ++ map f (take 1 de)) ++ map f (drop 1 de)",
  "Rattle.std.specs.Lemmas.Io.length_joined":
    "+a,+b,+c,+d,+e|5|≡|length (abc ++ de)",
  "Rattle.std.specs.Lemmas.Io.or_true":
    "+a,||,true|true|≡|",
  "Rattle.std.specs.Lemmas.Io.take_front":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (abc ++ de)",
  "Rattle.std.specs.Lemmas.Streams.at_offset":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "Rattle.std.specs.Lemmas.Streams.drop_least":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop (min (length abcde) 1) abcde",
  "Rattle.std.specs.Lemmas.Streams.either":
    "+b|+b,or,not,+b|⊢|",
  "Rattle.std.specs.Lemmas.Streams.take_least":
    "+a,+b,c,d,e|+a,+b|≡|take (min (length abcde) 2) abcde",
  "Rattle.std.specs.Lemmas.StreamsKnown.drop_both":
    "a,b,c,d,+e,+f|+e,+f|≡|drop (length (ab ++ gh)) (ab ++ (cd ++ ef))",
  "Rattle.std.specs.System.Lemmas.Net.true_or_false":
    "+test|+test,or,not,+test|⊢|",
  "family.102":
    "+a,&&,+b|+b,&&,+a|≡|",
  "family.103":
    "a,+d,e|+d|≡|get_elem? (a ++ de) 1",
  "family.105":
    "a,b,+c,+d,+e|*z,+c,+d,+e|≡|drop 1 (set abcde 1 z)",
  "family.108":
    "+a,+z,+c,+d,+e|5|≡|length (set abcde 1 z)",
  "family.109":
    "a,+d,+e|+d,+e|≡|drop 1 (a ++ de)",
  "family.11":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "family.113":
    "+b,||,true|true|≡|",
  "family.12":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|take 5 abcde",
  "family.121":
    "+a,&&,+b,&&,+c,&&,+d|+a,+b,+c,+d|⊢|",
  "family.122":
    "+a,+b,+c,+d|+a,&&,+b,&&,+c,&&,+d|⊢|",
  "family.127":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (set abcde 2 1)",
  "family.129":
    "a,+b,c,d,e,z|+b|≡|get_elem? (abcde ++ [ z ]) 1",
  "family.13":
    "+a,b,c,d,e|+a,*z|≡|take (1 + 1) (set abcde 1 z)",
  "family.134":
    "a,+b,c,d,e|+b|≡|get_elem? abcde 1",
  "family.139":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|take (length abcde - 1) (drop 1 abcde)",
  "family.145":
    "a,b,+c,+d,+e|+c,+d,+e|≡|drop 1 (drop 1 abcde)",
  "family.16":
    "+a,+b,+c,+d,+e|5|≡|length (abc ++ de)",
  "family.161":
    "a,+b,c,d,e|+b|≡|get_or (abc ++ de) 1 0",
  "family.162":
    "a,b,c,d,e,+z|+z|≡|",
  "family.165":
    "+a,+b,+c,+d,+e,+z|+z,+e,+d,+c,+b,+a|≡|reverse (abcde ++ (z ∷ []))",
  "family.166":
    "+z,+z,+z|+z|≡|get_elem? (replicate 3 z) 1",
  "family.168":
    "a,b,+c,+d,+e|+c,+d,+e|≡|drop 2 (set abcde 1 z)",
  "family.17":
    "+a,&&,+b|+a|⊢|",
  "family.174":
    "+a,+b,c,+d,e|+a,+b,+d|≡|take (2 + 1) (take 2 abc ++ de)",
  "family.18":
    "+a,&&,+b|+b|⊢|",
  "family.181":
    "+a,+b,c,d,e|+f a,+f b|≡|map f (take 2 abcde)",
  "family.187":
    "a,+b,c,d,e|+b|≡|get_or (take 2 abcde) 1 0",
  "family.189":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|drop 0 abcde",
  "family.19":
    "a,b,c,+d,+e|+d,+e|≡|drop 2 (drop 1 abcde)",
  "family.190":
    "+a,+b,c,d,e|+a,+b|≡|take 2 abcde",
  "family.198":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|take 4 (drop 1 abcde)",
  "family.200":
    "+a,+d,e|+a,+d|≡|take 2 (a ++ de)",
  "family.207":
    "+a,+y,+w,+z|+a,+a,+y,+w,+z|≡|(((a ++ [ a ]) ++ [ y ]) ++ [ w ]) ++ [ z ]",
  "family.25":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|take (length abcde) abcde",
  "family.26":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "family.30":
    "+it,&&,true|+it|≡|",
  "family.33":
    "+a,+b,+c|3|≡|length (take 3 abcde)",
  "family.35":
    "+a,+b,+c,d,e|+a,+b,+c|≡|take (2 + 1) abcde",
  "family.38":
    "a,+b,c,d,e|+b|≡|get_elem? (abc ++ de) 1",
  "family.4":
    "-a,-b,-c,-d,-e|[ ]|≡|drop 5 abcde",
  "family.41":
    "+b,&&,false|false|≡|",
  "family.43":
    "+a,+b|+a,&&,+b|⊢|",
  "family.45":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 (abc ++ de)",
  "family.47":
    "-a,-b,-c,-d,-e|[ ]|≡|drop (length abcde) abcde",
  "family.49":
    "+b|+a,||,+b|⊢|",
  "family.5":
    "+b|+b,or,not,+b|⊢|",
  "family.51":
    "a,+b,+c,d,e|+b,+c|≡|drop 1 (take (1 + 2) abcde)",
  "family.58":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (take 3 abcde)",
  "family.6":
    "a,b,c,+d,+e|+d,+e|≡|drop (length abc) (abc ++ de)",
  "family.61":
    "+a,||,+b|+a,or,+b|⊢|",
  "family.63":
    "a,+b,c,d,e|+b|≡|get_elem? (take 2 abcde) 1",
  "family.65":
    "a,b,c,+d,e|+d|≡|get_or (drop 2 abcde) 1 z",
  "family.66":
    "+b,||,false|+b|≡|",
  "family.7":
    "+a,+b,+c,d,e|+a,+b,+c|≡|take (length abc) (abc ++ de)",
  "family.71":
    "+z,+z,+z|3|≡|length (replicate 3 z)",
  "family.72":
    "+a|+a,||,+b|⊢|",
  "family.73":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (abc ++ de)",
  "family.77":
    "+f a,+f b,+f c,+f d,+f e|5|≡|length (map f abcde)",
  "family.78":
    "+a,+b,+c,+d,e|+a,+b,+c,+d|≡|take (length abc + 1) (abc ++ de)",
  "family.8":
    "+a,&&,+b|+a,+b|⊢|",
  "family.81":
    "-a,-b,-c,-d,-e|[ ]|≡|drop 1 (take 1 abcde)",
  "family.82":
    "+a,+b,c,d,e|+a,+b|≡|take 2 abcde",
  "family.83":
    "+d,+e|2 ≤ 5|⊢|length de ≤ length (abc ++ de)",
  "family.84":
    "+b,+c,+d,+e|4|≡|length (drop 1 abcde)",
  "family.85":
    "+a,+b,+c|3 ≤ 3|⊢|length (take 3 abcde) ≤ 3",
  "family.86":
    "-a,-b,-c,-d,-e|[ ]|≡|take 0 abcde",
  "family.87":
    "+a,+b,+c,z,+d,+e|+a,+b,+c,*y,+d,+e|≡|set (abc ++ z ∷ de) (length abc) y",
  "family.90":
    "a,+b,c,d,e|+f b|≡|get_elem? (map f abcde) 1",
  "family.91":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (set abcde 3 z)",
  "family.95":
    "+a,+b,+c|3 ≤ 5|⊢|length abc ≤ length (abc ++ de)",
  "family.99":
    "+a,+b,+c,+d,+e|+f a,+f b,+f c,+f d,+f e|≡|map f (abc ++ de)",
  "harvest.6384d44c99dc789f708e4e2153be008678c95c4167bf9239c85622cd3c2fcff9":
    "+a,+b,c,d,e|+a,+b|≡|take 1 abcde ++ drop 1 (take 2 abcde)",
  "harvest.6c075c2482ee523eb4a243f2e6974160f26a210d9e683993ff5eaf7a357ec361":
    "a,b,c,d,+e|+e|≡|drop (length abc + 1) (abc ++ de)",
  "harvest.a0be232e3467611833523581a5a64257b67c9809fbd9c4d08721188d5796891a":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "harvest.d9c1e83d35d043186beabfdbbb0eca4684f1862dc9db0718b1c57474c982a02b":
    "a,+b,+c,d,e|+b,+c|≡|take 2 (drop 1 (take 3 abcde))",
  "harvest.f9b1c1009ce076f679fac1b20a38392e6fd42566f4dee3c77c63b9152da2a513":
    "+a,+b,c,d,e|+a,+b|≡|take (suc 1) abcde",
  "harvest.fe48a867aa5f3ba242be2d1a969f8d5fc32c23dd796f46f015da01a52ca6b85b":
    "a,+b,c,d,e|+b|≡|get_or abcde 1 y",
  "native.List.a_slice":
    "+b,+c,+d|3|≡|length (take 3 (drop 1 abcde))",
  "native.List.a_slice_of_a_slice":
    "a,b,c,+d,+e|+d,+e|≡|take 3 (drop 1 (take 4 (drop 2 abcde)))",
  "native.List.a_write_leaves_the_front":
    "a,+b,c|+b|≡|",
  "native.List.drop-append":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 (abc ++ de)",
  "native.List.drop-append_of_le":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 (abc ++ de)",
  "native.List.drop-drop":
    "a,b,c,+d,+e|+d,+e|≡|drop 2 (drop 1 abcde)",
  "native.List.drop-eq-get_or-cons":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "native.List.drop-length":
    "-a,-b,-c,-d,-e|[ ]|≡|drop (length abcde) abcde",
  "native.List.drop-replicate":
    "+z,+z,+z|+z,+z|≡|drop 1 (replicate 3 z)",
  "native.List.drop-set-add":
    "a,b,+c,d,+e|+c,*z,+e|≡|drop 2 (set abcde (2 + 1) z)",
  "native.List.drop-set_of_lt":
    "a,b,+c,+d,+e|+c,+d,+e|≡|drop 2 (set abcde 1 z)",
  "native.List.drop-take":
    "a,+b,+c,d,e|+b,+c|≡|drop 1 (take 3 abcde)",
  "native.List.drop_left":
    "a,b,c,+d,+e|+d,+e|≡|drop (length abc) (abc ++ de)",
  "native.List.drop_of_length-le":
    "-a,-b,-c,-d,-e|[ ]|≡|drop 5 abcde",
  "native.List.get_elem?-eq-get_or":
    "a,+b,c,d,e|+b|≡|get_elem? abcde 1",
  "native.List.get_or-append":
    "a,+b,c,d,e|+b|≡|get_or (abc ++ de) 1 z",
  "native.List.get_or-append_right":
    "a,+d,e|+d|≡|get_or (a ++ de) 1 z",
  "native.List.get_or-drop":
    "a,b,c,+d,e|+d|≡|get_or (drop 2 abcde) 1 z",
  "native.List.get_or-eq_default":
    "a,b,c,d,e|*z|≡|get_or abcde 5 z",
  "native.List.get_or-map":
    "a,+b,c,d,e|+f b|≡|get_or (map f abcde) 1 (f z)",
  "native.List.get_or-map_of_lt":
    "a,+b,c,d,e|+f b|≡|get_or (map f abcde) 1 y",
  "native.List.get_or-map_same":
    "a,+b,c,d,e|+f b|≡|get_or (map f abcde) 1 z",
  "native.List.get_or-replicate":
    "+z,+z,+z|+z|≡|get_or (replicate 3 z) 1 y",
  "native.List.get_or-reverse":
    "a,b,c,+d,e|+d|≡|get_or (reverse abcde) 1 z",
  "native.List.get_or-set_same":
    "a,b,c,d,e|*z|≡|get_or (set abcde 1 z) 1 y",
  "native.List.get_or-take":
    "a,+b,c,d,e|+b|≡|get_or (take 2 abcde) 1 z",
  "native.List.get_or_irrel":
    "a,+b,c,d,e|+b|≡|get_or abcde 1 z",
  "native.List.length-append":
    "+a,+b,+c,+d,+e|5|≡|length (abc ++ de)",
  "native.List.length-drop":
    "+b,+c,+d,+e|4|≡|length (drop 1 abcde)",
  "native.List.length-map":
    "+f a,+f b,+f c,+f d,+f e|5|≡|length (map f abcde)",
  "native.List.length-replicate":
    "+z,+z,+z|3|≡|length (replicate 3 z)",
  "native.List.length-reverse":
    "+e,+d,+c,+b,+a|5|≡|length (reverse abcde)",
  "native.List.length-set":
    "+a,+z,+c,+d,+e|5|≡|length (set abcde 1 z)",
  "native.List.length-take":
    "+a,+b,+c|3|≡|length (take 3 abcde)",
  "native.List.length-take_of_le":
    "+a,+b,+c|3|≡|length (take 3 abcde)",
  "native.List.map-drop":
    "a,+b,+c,+d,+e|+f b,+f c,+f d,+f e|≡|map f (drop 1 abcde)",
  "native.List.map-set":
    "+a,b,+c,+d,+e|+f a,*f z,+f c,+f d,+f e|≡|map f (set abcde 1 z)",
  "native.List.map-take":
    "+a,+b,c,d,e|+f a,+f b|≡|map f (take 2 abcde)",
  "native.List.replicate-append-replicate":
    "+z,+z,+z|+z,+z,+z,+z,+z,+z|≡|replicate 3 z ++ replicate 3 z",
  "native.List.set-eq-take-append-cons-drop":
    "+a,b,+c,+d,+e|+a,*z,+c,+d,+e|≡|set abcde 1 z",
  "native.List.set-get_or":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|set abcde 1 (get_or abcde 1 z)",
  "native.List.set-set":
    "+a,b,+c,+d,+e|+a,*y,+c,+d,+e|≡|set (set abcde 1 z) 1 y",
  "native.List.set_of_length-le":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|set abcde 5 z",
  "native.List.take-add":
    "+a,+b,+c,d,e|+a,+b,+c|≡|take (2 + 1) abcde",
  "native.List.take-append":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (abc ++ de)",
  "native.List.take-append_of_le":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (abc ++ de)",
  "native.List.take-length":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|take (length abcde) abcde",
  "native.List.take-replicate":
    "+z,+z,+z|+z,+z|≡|take 2 (replicate 3 z)",
  "native.List.take-set":
    "+a,b,c,d,e|+a,*z|≡|take 2 (set abcde 1 z)",
  "native.List.take-set_of_le":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (set abcde 3 z)",
  "native.List.take-suc":
    "+a,+b,c,d,e|+a,+b|≡|take (suc 1) abcde",
  "native.List.take-take":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (take 3 abcde)",
  "native.List.take_left":
    "+a,+b,+c,d,e|+a,+b,+c|≡|take (length abc) (abc ++ de)",
  "native.List.take_of_length-le":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|take 5 abcde",
  "rattle_lemmas.Elem.drop-suc-set":
    "a,b,+c,+d,+e|+c,+d,+e|≡|drop (1 + 1) (set abcde 1 z)",
  "rattle_lemmas.Elem.get_elem?-append_right":
    "a,+d,e|+d|≡|get_elem? (a ++ de) 1",
  "rattle_lemmas.Elem.get_elem?-drop":
    "a,b,c,+d,e|+d|≡|get_elem? (drop 2 abcde) 1",
  "rattle_lemmas.Elem.get_elem?-map":
    "a,+b,c,d,e|+f b|≡|get_elem? (map f abcde) 1",
  "rattle_lemmas.List.drop-off":
    "a,b,c,d,+e|+e|≡|drop (length abc + 1) (abc ++ de)",
  "rattle_lemmas.List.drop_at_suc":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "rattle_lemmas.List.get_or-of-get_elem?":
    "a,+b,c,d,e|+b|≡|get_or abcde 1 y",
  "rattle_lemmas.List.take-append-drop-take":
    "+a,+b,c,d,e|+a,+b|≡|take 1 abcde ++ drop 1 (take 2 abcde)",
  "rattle_lemmas.List.take-drop-take":
    "a,+b,+c,d,e|+b,+c|≡|take 2 (drop 1 (take 3 abcde))",
  "rattle_lemmas.List.take-take_of_le":
    "+a,+b,c,d,e|+a,+b|≡|take 2 (take 3 abcde)",
  "rattle_lemmas.List.take_at_suc":
    "+a,+b,c,d,e|+a,+b|≡|take (suc 1) abcde",
  "rattle_lemmas.Lookup.get-front":
    "a,+b,c,d,e,z|+b|≡|get_elem? (abcde ++ [ z ]) 1",
  "rattle_lemmas.Lookup.set-mid":
    "+a,+b,+c,z,+d,+e|+a,+b,+c,*y,+d,+e|≡|set (abc ++ z ∷ de) (length abc) y",
  "rattle_lemmas.Lookup.take-le":
    "+a,+b,+c|3 ≤ 3|⊢|length (take 3 abcde) ≤ 3",
  "rattle_lemmas.Slice.drop_take_swap":
    "a,+b,+c,d,e|+b,+c|≡|drop 1 (take (1 + 2) abcde)",
  "rattle_lemmas.Slice.take-append-add":
    "+a,+b,+c,+d,e|+a,+b,+c,+d|≡|take (length abc + 1) (abc ++ de)",
  "rattle_lemmas.Slice.take-append-take-drop":
    "+a,+b,c,d,e|+a,+b|≡|take 1 abcde ++ take (2 - 1) (drop 1 abcde)",
  "std.Bool.and-false":
    "+b,&&,false|false|≡|",
  "std.Bool.and-not_self":
    "+a,&&,not,+a|false|≡|",
  "std.Bool.and-true":
    "+b,&&,true|+b|≡|",
  "std.Bool.and_comm":
    "+a,&&,+b|+b,&&,+a|≡|",
  "std.Bool.and_self":
    "+b,&&,+b|+b|≡|",
  "std.Bool.and_self_left":
    "+a,&&,+a,&&,+b|+a,&&,+b|≡|",
  "std.Bool.false-and":
    "false,&&,+b|false|≡|",
  "std.Bool.false-or":
    "false,||,+b|+b|≡|",
  "std.Bool.not-and_self":
    "not,+a,&&,+a|false|≡|",
  "std.Bool.not-or_self":
    "not,+a,||,+a|true|≡|",
  "std.Bool.or-false":
    "+b,||,false|+b|≡|",
  "std.Bool.or-not_self":
    "+a,||,not,+a|true|≡|",
  "std.Bool.or-true":
    "+b,||,true|true|≡|",
  "std.Bool.or_comm":
    "+a,||,+b|+b,||,+a|≡|",
  "std.Bool.or_self":
    "+b,||,+b|+b|≡|",
  "std.Bool.or_self_left":
    "+a,||,+a,||,+b|+a,||,+b|≡|",
  "std.Bool.true-and":
    "true,&&,+b|+b|≡|",
  "std.Bool.true-or":
    "true,||,+b|true|≡|",
  "std.List.drop-eq-get_elem-cons":
    "a,+b,+c,+d,+e|+b,+c,+d,+e|≡|drop 1 abcde",
  "std.List.drop_of_length-le":
    "-a,-b,-c,-d,-e|[ ]|≡|drop 5 abcde",
  "std.List.get_elem-append_left":
    "a,+b,c,d,e|+b|≡|get_elem (abc ++ de) 1 True",
  "std.List.get_elem-append_right":
    "a,+d,e|+d|≡|get_elem (a ++ de) 1 True",
  "std.List.get_elem-cons-zero":
    "+z,a,b,c,d,e|+z|≡|get_elem (z ∷ abcde) zero True",
  "std.List.get_elem-eq-get_or":
    "a,+b,c,d,e|+b|≡|get_elem abcde 1 True",
  "std.List.get_elem-map":
    "a,+b,c,d,e|+f b|≡|get_elem (map f abcde) 1 True",
  "std.List.get_elem-take":
    "a,+b,c,d,e|+b|≡|get_elem (take 2 abcde) 1 True",
  "std.List.get_elem?-eq-get_elem":
    "a,+b,c,d,e|+b|≡|get_elem? abcde 1",
  "std.List.get_elem_idx_eq":
    "a,+b,c,d,e|+b|≡|get_elem abcde 1 True",
  "std.List.length-append":
    "+a,+b,+c,+d,+e|5|≡|length (abc ++ de)",
  "std.List.length-drop":
    "+b,+c,+d,+e|4|≡|length (drop 1 abcde)",
  "std.List.length-map":
    "+f a,+f b,+f c,+f d,+f e|5|≡|length (map f abcde)",
  "std.List.length-replicate":
    "+z,+z,+z|3|≡|length (replicate 3 z)",
  "std.List.length-reverse":
    "+e,+d,+c,+b,+a|5|≡|length (reverse abcde)",
  "std.List.length-set":
    "+a,+z,+c,+d,+e|5|≡|length (set abcde 1 z)",
  "std.List.length-take":
    "+a,+b,+c|3|≡|length (take 3 abcde)",
  "std.List.map-append":
    "+a,+b,+c,+d,+e|+f a,+f b,+f c,+f d,+f e|≡|map f (abc ++ de)",
  "std.List.replicate-append-replicate":
    "+z,+z,+z|+z,+z,+z,+z,+z,+z|≡|replicate 3 z ++ replicate 3 z",
  "std.List.reverse-append":
    "+a,+b,+c,+d,+e|+e,+d,+c,+b,+a|≡|reverse (abc ++ de)",
  "std.List.reverse-cons":
    "+z,+a,+b,+c,+d,+e|+e,+d,+c,+b,+a,+z|≡|reverse (z ∷ abcde)",
  "tactic.and-both":
    "+a,+b|+a,&&,+b|⊢|",
  "tactic.and-false":
    "+a,&&,false|false|≡|",
  "tactic.and-l":
    "+a,&&,+b|+a|⊢|",
  "tactic.and-left":
    "+a,&&,+b|+a|⊢|",
  "tactic.and-r":
    "+a,&&,+b|+b|⊢|",
  "tactic.and-right":
    "+a,&&,+b|+b|⊢|",
  "tactic.and_true_r":
    "+a,&&,true|+a|≡|",
  "tactic.bcase":
    "+t|+t,or,not,+t|⊢|",
  "tactic.bool-split":
    "+b|+b,or,not,+b|⊢|",
  "tactic.both":
    "+a,&&,+b|+a,+b|⊢|",
  "tactic.both_true":
    "+a,+b|+a,&&,+b|⊢|",
  "tactic.drop_none":
    "+a,+b,+c,+d,+e|+a,+b,+c,+d,+e|≡|drop 0 abcde",
  "tactic.either":
    "+p,||,+q|+p,or,+q|⊢|",
  "tactic.ltb-cases":
    "+b|+b,or,not,+b|⊢|",
  "tactic.or-false":
    "+a,||,false|+a|≡|",
  "tactic.or-t-r2":
    "+b|+a,||,+b|⊢|",
  "tactic.or-true-left":
    "+a|+a,||,+b|⊢|",
  "tactic.orT":
    "+a,||,+b|+a,or,+b|⊢|",
  "tactic.slice-done-b":
    "-a,-b,-c,-d,-e|[ ]|≡|take (1 - 2) (drop 2 abcde)",
  "tactic.take-zero":
    "-a,-b,-c,-d,-e|[ ]|≡|take 0 abcde",
}
