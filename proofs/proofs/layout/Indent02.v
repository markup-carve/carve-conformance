From Coq Require Import Arith Lia.

(* Indentation left on a body line of a code fence or comment block inside
   list items (spec/0.2 syntax-blocks.md, C2-B-027, C2-B-029).
   content: the content column of the innermost item. Subtraction stops at 0. *)
Definition body_indent (content opener column : nat) : nat :=
  if Nat.ltb opener content then column - opener
  else (column - content) - (opener - content).

(* Stripping the item and then the fence leaves the indent past the opener. *)
Theorem indent_counts_from_opener : forall content opener column,
  body_indent content opener column = column - opener.
Proof.
  intros content opener column. unfold body_indent.
  destruct (Nat.ltb_spec opener content); lia.
Qed.

Theorem body_at_opener_has_no_indent : forall content opener column,
  column <= opener -> body_indent content opener column = 0.
Proof. intros. rewrite indent_counts_from_opener. lia. Qed.

Theorem relative_indent_survives : forall content opener c d,
  opener <= c -> c <= d ->
  body_indent content opener d - body_indent content opener c = d - c.
Proof. intros. rewrite !indent_counts_from_opener. lia. Qed.
