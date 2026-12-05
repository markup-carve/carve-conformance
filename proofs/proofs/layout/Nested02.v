From Coq Require Import List Bool Arith Lia.
Import ListNotations.
Require Ownership02.

(* Carve 0.2 ownership of the lines below a chain of nested list items
   (spec/0.2 syntax-blocks.md, C2-B-012, C2-B-013, C2-B-025, C2-B-026,
   C2-B-137, C2-B-228). Inputs are classified lines, not source text. *)
Inductive line :=
| Text (column : nat)
| Blank
| Comment (column : nat)
| Interrupter (column : nat).

(* The marker columns of the open items, innermost first. *)
Record state := State {
  items : list nat;
  paragraph_open : bool
}.

(* C2-B-026: from the inside out, every item that does not own the line closes. *)
Fixpoint close (ms : list nat) (column : nat) : list nat :=
  match ms with
  | [] => []
  | m :: outer => if Nat.ltb m column then ms else close outer column
  end.

Definition step (s : state) (l : line) : state :=
  match l with
  | Comment _ => s
  | Blank => State (items s) false
  | Text column =>
      if paragraph_open s then s else State (close (items s) column) true
  | Interrupter column => State (close (items s) column) false
  end.

Fixpoint run (s : state) (ls : list line) : state :=
  match ls with
  | [] => s
  | l :: rest => run (step s l) rest
  end.

(* How many items hold each line. Blank and comment-only lines have no owner. *)
Fixpoint depths (s : state) (ls : list line) : list (option nat) :=
  match ls with
  | [] => []
  | l :: rest =>
      let next := step s l in
      match l with
      | Text _ | Interrupter _ => Some (length (items next))
      | _ => None
      end :: depths next rest
  end.

(* A nested item's marker stands past the marker of the item around it. *)
Fixpoint nested (ms : list nat) : Prop :=
  match ms with
  | [] => True
  | m :: outer => Forall (fun o => o < m) outer /\ nested outer
  end.

Theorem innermost_owner : forall ms c,
  exists closed, ms = closed ++ close ms c /\
    Forall (fun m => c <= m) closed /\
    match close ms c with [] => True | m :: _ => m < c end.
Proof.
  induction ms as [| m outer IH]; intros c; simpl.
  - exists []. auto.
  - destruct (Nat.ltb_spec m c) as [Hm | Hm].
    + exists []. auto.
    + destruct (IH c) as [closed [He [Hc Ho]]].
      exists (m :: closed). simpl. rewrite <- He. auto.
Qed.

(* C2-B-025 and C2-B-026 agree: the items left open are exactly those whose
   marker the line is indented past. *)
Theorem open_items_are_the_owners : forall ms c,
  nested ms -> close ms c = filter (fun m => Nat.ltb m c) ms.
Proof.
  induction ms as [| m outer IH]; intros c H; simpl in *; [reflexivity |].
  destruct H as [Hm Hn]. destruct (Nat.ltb_spec m c) as [Hc | Hc]; [| apply IH; assumption].
  f_equal. clear IH Hn. induction Hm as [| o rest Ho Hrest IHr]; [reflexivity |].
  simpl. destruct (Nat.ltb_spec o c); [f_equal; exact IHr | lia].
Qed.

Theorem deeper_line_keeps_more_items : forall ms c d,
  c <= d -> length (close ms c) <= length (close ms d).
Proof.
  induction ms as [| m outer IH]; intros c d H; simpl; [lia |].
  destruct (Nat.ltb_spec m c), (Nat.ltb_spec m d); simpl; try lia.
  - destruct (innermost_owner outer c) as [closed [He _]].
    apply (f_equal (@length nat)) in He. rewrite length_app in He. lia.
  - apply IH. assumption.
Qed.

Theorem lazy_line_closes_nothing : forall s c,
  paragraph_open s = true -> step s (Text c) = s.
Proof. intros [ms p] c H. simpl in *. subst. reflexivity. Qed.

Theorem interrupter_as_without_paragraph : forall ms p c,
  items (step (State ms p) (Interrupter c)) = items (step (State ms false) (Text c)).
Proof. reflexivity. Qed.

Theorem step_closes_from_inside : forall s l,
  exists closed, items s = closed ++ items (step s l).
Proof.
  intros [ms p] [c | | c | c]; simpl; try (exists []; reflexivity).
  - destruct p; [exists []; reflexivity |].
    destruct (innermost_owner ms c) as [closed [He _]]. exists closed. exact He.
  - destruct (innermost_owner ms c) as [closed [He _]]. exists closed. exact He.
Qed.

Theorem closed_items_stay_closed : forall ls s,
  exists closed, items s = closed ++ items (run s ls).
Proof.
  induction ls as [| l rest IH]; intros s; simpl; [exists []; reflexivity |].
  destruct (step_closes_from_inside s l) as [a Ha].
  destruct (IH (step s l)) as [b Hb].
  exists (a ++ b). rewrite <- app_assoc, <- Hb. exact Ha.
Qed.

Lemma nested_suffix : forall closed ms, nested (closed ++ ms) -> nested ms.
Proof. induction closed as [| m rest IH]; simpl; intros ms H; [assumption | apply IH, H]. Qed.

Theorem run_keeps_nesting : forall ls s, nested (items s) -> nested (items (run s ls)).
Proof.
  intros ls s H. destruct (closed_items_stay_closed ls s) as [closed He].
  rewrite He in H. exact (nested_suffix _ _ H).
Qed.

Definition is_comment (l : line) : bool :=
  match l with Comment _ => true | _ => false end.

Theorem comment_lines_unseen : forall ls s,
  run s (filter (fun l => negb (is_comment l)) ls) = run s ls.
Proof. induction ls as [| l rest IH]; intros s; [reflexivity |]. destruct l; simpl; apply IH. Qed.

Definition single_line (l : line) : Ownership02.line :=
  match l with
  | Text c => Ownership02.Text c
  | Blank => Ownership02.Blank
  | Comment c => Ownership02.Comment c
  | Interrupter c => Ownership02.Interrupter c
  end.

Definition single_state (s : state) : Ownership02.state :=
  Ownership02.State (match items s with [] => false | _ => true end) (paragraph_open s) false.

(* On one item this model is Ownership02. *)
Theorem single_item_step : forall m s l,
  items s = [m] \/ items s = [] ->
  single_state (step s l) = Ownership02.step m (single_state s) (single_line l).
Proof.
  intros m [ms p] l [H | H]; simpl in H; subst; destruct l as [c | | c | c], p;
    unfold single_state, Ownership02.step, Ownership02.owns; simpl;
    try reflexivity; destruct (Nat.ltb m c); reflexivity.
Qed.

Theorem single_item_run : forall m ls s,
  items s = [m] \/ items s = [] ->
  single_state (run s ls) = Ownership02.run m (single_state s) (map single_line ls).
Proof.
  intros m ls. induction ls as [| l rest IH]; intros s H; [reflexivity |].
  simpl. rewrite <- (single_item_step m s l H). apply IH.
  destruct (step_closes_from_inside s l) as [closed He].
  destruct H as [H | H]; rewrite H in He; destruct closed as [| x closed]; simpl in He.
  - left. auto.
  - right. injection He as _ He. symmetry in He. apply app_eq_nil in He. apply He.
  - right. auto.
  - discriminate.
Qed.
