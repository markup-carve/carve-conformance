From Coq Require Import List Bool Arith Lia.
Import ListNotations.
Require Nested02.

(* What a list marker does in Carve 0.2 (spec/0.2 syntax-blocks.md, C2-B-015,
   C2-B-030, C2-B-049 to C2-B-055). Extends Nested02 with markers. *)
Inductive line :=
| Text (column : nat)
| Blank
| Comment (column : nat)
| Interrupter (column : nat)
(* kind: the bullet character, or the ordered style and delimiter (C2-B-049).
   interrupts: a bullet, a bare dot or the value 1 (C2-B-015). *)
| Marker (column kind : nat) (interrupts : bool).

(* The latest item of an open list. Its marker column is the list's column. *)
Record item := Item { column : nat; kind : nat }.

(* Open items, innermost first. *)
Record state := State { items : list item; paragraph_open : bool; blanks : nat }.

Definition initial : state := State [] false 0.

Fixpoint close (is : list item) (c : nat) : list item :=
  match is with
  | [] => []
  | i :: outer => if Nat.ltb (column i) c then is else close outer c
  end.

(* The open list a marker at column c is read at: the outermost one that does
   not stand left of it. None: the marker is indented past every list. *)
Fixpoint read_at (is : list item) (c : nat) : option item :=
  match is with
  | [] => None
  | i :: outer =>
      if Nat.ltb (column i) c then None
      else match read_at outer c with None => Some i | found => found end
  end.

Inductive verdict := NoOwner | Held (depth : nat) | Opens (depth : nat) | Continues (depth : nat).

Definition continues (s : state) (i : item) (k : nat) : bool :=
  Nat.eqb (kind i) k && Nat.ltb (blanks s) 3.

(* C2-B-015, C2-B-024: a marker line that is text of the open paragraph. *)
Definition lazy_marker (s : state) (c : nat) (interrupts : bool) : bool :=
  match read_at (items s) c, items s with
  | Some _, _ => false
  | None, [] => paragraph_open s
  | None, _ => paragraph_open s && negb interrupts
  end.

Definition step (s : state) (l : line) : state :=
  match l with
  | Comment _ => s
  | Blank => State (items s) false (S (blanks s))
  | Text c => State (if paragraph_open s then items s else close (items s) c) true 0
  | Interrupter c => State (close (items s) c) false 0
  | Marker c k interrupts =>
      if lazy_marker s c interrupts then State (items s) true 0
      else State (Item c k :: close (items s) c) true 0
  end.

Definition judge (s : state) (l : line) : verdict :=
  let depth := length (items (step s l)) in
  match l with
  | Blank | Comment _ => NoOwner
  | Text _ | Interrupter _ => Held depth
  | Marker c k interrupts =>
      if lazy_marker s c interrupts then Held depth
      else match read_at (items s) c with
      | Some i => if continues s i k then Continues depth else Opens depth
      | None => Opens depth
      end
  end.

Fixpoint verdicts (s : state) (ls : list line) : list verdict :=
  match ls with
  | [] => []
  | l :: rest => judge s l :: verdicts (step s l) rest
  end.

Fixpoint run (s : state) (ls : list line) : state :=
  match ls with [] => s | l :: rest => run (step s l) rest end.

Definition nested (s : state) : Prop := Nested02.nested (map column (items s)).

Lemma close_columns : forall is c,
  map column (close is c) = Nested02.close (map column is) c.
Proof.
  induction is as [| i outer IH]; intros c; simpl; [reflexivity |].
  destruct (Nat.ltb (column i) c); [reflexivity | apply IH].
Qed.

Lemma nested_close : forall is c,
  Nested02.nested (map column is) -> Nested02.nested (map column (close is c)).
Proof.
  intros is c H. rewrite close_columns.
  destruct (Nested02.innermost_owner (map column is) c) as [closed [He _]].
  rewrite He in H. exact (Nested02.nested_suffix _ _ H).
Qed.

Lemma kept_items_stand_left : forall is c,
  Nested02.nested (map column is) ->
  Forall (fun o => o < c) (map column (close is c)).
Proof.
  intros is c H. rewrite close_columns, (Nested02.open_items_are_the_owners _ _ H).
  apply Forall_forall. intros o Ho. apply filter_In in Ho as [_ Ho].
  apply Nat.ltb_lt. exact Ho.
Qed.

(* Every item stands past the marker of the item around it, whatever the input. *)
Theorem step_keeps_nesting : forall s l, nested s -> nested (step s l).
Proof.
  intros [is p b] l H. unfold nested in *. simpl in H.
  destruct l as [c | | c | c | c k i]; simpl; try assumption.
  - destruct p; simpl; [assumption | apply nested_close, H].
  - apply nested_close, H.
  - destruct (lazy_marker _ c i); simpl; [assumption |].
    split; [apply kept_items_stand_left, H | apply nested_close, H].
Qed.

Theorem reachable_states_are_nested : forall ls s, nested s -> nested (run s ls).
Proof.
  induction ls as [| l rest IH]; intros s H; simpl; [assumption |].
  apply IH, step_keeps_nesting, H.
Qed.

Lemma read_at_left : forall is c,
  Forall (fun o => o < c) (map column is) -> read_at is c = None.
Proof.
  intros [| i outer] c H; simpl in *; [reflexivity |].
  inversion H as [| ? ? Hi Hrest]. subst. apply Nat.ltb_lt in Hi. rewrite Hi. reflexivity.
Qed.

(* C2-B-054, C2-B-055 and C2-B-049 in one statement: with the lists `outer`
   left of the marker, it is read at the next list `i`, also when it stands left
   of that list's column. *)
Theorem marker_reads_next_deeper_list : forall inner i outer c,
  Nested02.nested (map column (inner ++ i :: outer)) ->
  Forall (fun o => o < c) (map column outer) -> c <= column i ->
  read_at (inner ++ i :: outer) c = Some i.
Proof.
  induction inner as [| j inner IH]; intros i outer c Hn Ho Hc; simpl in *.
  - rewrite (read_at_left outer c Ho).
    destruct (Nat.ltb_spec (column i) c); [lia | reflexivity].
  - destruct Hn as [Hj Hn]. rewrite (IH i outer c Hn Ho Hc).
    rewrite map_app, Forall_app in Hj. destruct Hj as [_ Hj]. simpl in Hj.
    inversion Hj. subst. destruct (Nat.ltb_spec (column j) c); [lia | reflexivity].
Qed.

Corollary marker_left_of_every_list : forall inner i c,
  Nested02.nested (map column (inner ++ [i])) -> c <= column i ->
  read_at (inner ++ [i]) c = Some i.
Proof. intros. apply marker_reads_next_deeper_list; simpl; auto. Qed.

Theorem marker_past_every_list_nests : forall s c k,
  nested s -> items s <> [] -> Forall (fun o => o < c) (map column (items s)) ->
  judge s (Marker c k true) = Opens (S (length (items s))).
Proof.
  intros [is p b] c k Hn He Hl. simpl in *. unfold judge, step, lazy_marker. simpl.
  rewrite (read_at_left is c Hl). destruct is as [| i outer]; [contradiction |].
  rewrite andb_false_r. simpl. inversion Hl as [| ? ? Hi _]. subst.
  apply Nat.ltb_lt in Hi. rewrite Hi. reflexivity.
Qed.

Theorem read_marker_never_lazy : forall s c k interrupts i,
  read_at (items s) c = Some i ->
  judge s (Marker c k interrupts) =
    let depth := S (length (close (items s) c)) in
    if continues s i k then Continues depth else Opens depth.
Proof.
  intros s c k interrupts i H. unfold judge, step, lazy_marker. rewrite H. simpl.
  destruct (continues s i k); reflexivity.
Qed.

Theorem three_blanks_end_the_list : forall s i k,
  3 <= blanks s -> continues s i k = false.
Proof.
  intros s i k H. unfold continues. apply Nat.ltb_ge in H. rewrite H. apply andb_false_r.
Qed.

Theorem other_kind_opens_a_new_list : forall s i k,
  kind i <> k -> continues s i k = false.
Proof. intros s i k H. unfold continues. apply Nat.eqb_neq in H. rewrite H. reflexivity. Qed.

Theorem lazy_marker_is_text : forall s c k interrupts,
  lazy_marker s c interrupts = true ->
  step s (Marker c k interrupts) = step s (Text c).
Proof.
  intros [is p b] c k i H. simpl. rewrite H.
  unfold lazy_marker in H. simpl in H.
  destruct (read_at is c); [discriminate |].
  destruct is; [rewrite H | apply andb_true_iff in H as [H _]; rewrite H]; reflexivity.
Qed.

Theorem comment_line_unseen : forall s c, step s (Comment c) = s.
Proof. reflexivity. Qed.

(* Without markers this model is Nested02. *)
Theorem unmarked_step : forall s l l',
  match l, l' with
  | Text c, Nested02.Text c' | Comment c, Nested02.Comment c'
  | Interrupter c, Nested02.Interrupter c' => c = c'
  | Blank, Nested02.Blank => True
  | _, _ => False
  end ->
  Nested02.State (map column (items (step s l))) (paragraph_open (step s l)) =
  Nested02.step (Nested02.State (map column (items s)) (paragraph_open s)) l'.
Proof.
  intros [is p b] l l' H. destruct l, l'; simpl in *; try contradiction; subst;
    try reflexivity; try destruct p; rewrite ?close_columns; reflexivity.
Qed.
