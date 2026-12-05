From Coq Require Import List Bool Arith Lia.
Import ListNotations.

(* Which containers hold a line in Carve 0.2: items, quotes, divs, descriptions,
   footnotes, and the bodies of code fences and comment blocks (spec/0.2
   syntax-blocks.md). Inputs are classified lines, not source text. *)
Inductive content :=
| Blank
| Text (column : nat)
| Row (column : nat)
| Comment (column : nat)
(* interrupts: a bullet, a bare dot or the value 1 (C2-B-015). *)
| Marker (column kind : nat) (interrupts : bool)
| Colons (column length : nat)
| Backticks (column length : nat)
| Percents (column length : nat)
| TermMark (column : nat)
| DescriptionMark (column : nat)
| FootnoteMark (column : nat).

(* marks: the indent before each quote mark. Columns are counted behind the
   marks (C2-B-003). *)
Record line := Line { marks : list nat; rest : content }.

(* opened: the number of the line that opened the container. *)
Inductive frame :=
| Item (marker kind list opened : nat)
| Quote (opened : nat)
| Div (length opened : nat)
| Description (marker list opened : nat)
(* A term owns no lines (C2-B-071). It is open while its label is. *)
| Term (marker list opened : nat)
| Footnote (opened : nat).

Inductive body := Code (length : nat) | Hidden (length : nat).

(* Open containers, outermost first. *)
Record state := State {
  frames : list frame;
  paragraph_open : bool;
  blanks : nat;
  opaque : option body
}.

Definition initial : state := State [] false 0 None.

Definition column (c : content) : option nat :=
  match c with
  | Blank => None
  | Text c | Row c | Comment c | Marker c _ _ | Colons c _ | Backticks c _
  | Percents c _ | TermMark c | DescriptionMark c | FootnoteMark c => Some c
  end.

Definition next_column (ms : list nat) (c : content) : option nat :=
  match ms with m :: _ => Some m | [] => column c end.

Definition past (marker : nat) (c : option nat) : bool :=
  match c with None => true | Some c => Nat.ltb marker c end.

(* C2-B-025, C2-B-032: does the frame own the line, and which marks are left? *)
Definition owns (paragraph : bool) (f : frame) (ms : list nat) (c : content) : option (list nat) :=
  let check (b : bool) := if b then Some ms else None in
  match f with
  | Div _ _ => Some ms
  | Quote _ => match ms with [] => None | _ :: ms => Some ms end
  | Item m _ _ _ | Description m _ _ => check (past m (next_column ms c))
  | Footnote _ => check (past 0 (next_column ms c))
  | Term m _ _ =>
      check (match next_column ms c with None => true | at_column => paragraph && past m at_column end)
  end.

Record split := Split { owned : list frame; unowned : list frame; unread : list nat }.

Fixpoint walk (paragraph : bool) (fs : list frame) (ms : list nat) (c : content) : split :=
  match fs with
  | [] => Split [] [] ms
  | f :: inner =>
      match owns paragraph f ms c with
      | None => Split [] fs ms
      | Some ms' =>
          let s := walk paragraph inner ms' c in
          Split (f :: owned s) (unowned s) (unread s)
      end
  end.

Definition split_line (s : state) (l : line) : split :=
  walk (paragraph_open s) (frames s) (marks l) (rest l).

Fixpoint innermost (fs : list frame) : option frame :=
  match fs with [] => None | [f] => Some f | _ :: inner => innermost inner end.

Definition is_term (f : option frame) : bool :=
  match f with Some (Term _ _ _) => true | _ => false end.

(* A term does not hold the block below it. *)
Definition without_term (fs : list frame) : list frame :=
  if is_term (innermost fs) then removelast fs else fs.

(* C2-B-015, C2-B-235: the innermost owner has a marker of its own. *)
Definition nests (fs : list frame) : bool :=
  match innermost (without_term fs) with
  | Some (Item _ _ _ _) | Some (Description _ _ _) | Some (Footnote _) => true
  | _ => false
  end.

(* C2-B-020: a list inside a quote the line has no mark for does not count. *)
Fixpoint reaches_list (fs : list frame) : bool :=
  match fs with
  | [] | Quote _ :: _ => false
  | Item _ _ _ _ :: _ => true
  | _ :: inner => reaches_list inner
  end.

(* C2-B-049, C2-B-052 to C2-B-055. *)
Definition continued_list (s : state) (fs : list frame) (k : nat) : option nat :=
  match fs with
  | Item _ k' list _ :: _ => if Nat.eqb k k' && Nat.ltb (blanks s) 3 then Some list else None
  | _ => None
  end.

(* C2-B-016, C2-B-067: the description list whose column is c. *)
Definition description_list (s : state) (sp : split) (c : nat) : option nat :=
  match unread sp, unowned sp with
  | [], (Description m list _ | Term m list _) :: _ =>
      if Nat.eqb m c && Nat.ltb (blanks s) 3 then Some list else None
  | _, _ => None
  end.

Definition list_or (found : option nat) (n : nat) : nat :=
  match found with Some list => list | None => n end.

(* C2-B-081: a footnote definition stands at column 0 outside every container. *)
Definition defines (s : state) (l : line) (sp : split) (c : nat) : bool :=
  match c, marks l, owned sp with
  | 0, [], [] => match frames s with Footnote _ :: _ => true | _ => negb (paragraph_open s) end
  | _, _, _ => false
  end.

(* A mark that opens nothing here is text. *)
Definition read_mark (s : state) (l : line) (sp : split) : content :=
  match rest l with
  | FootnoteMark c => if defines s l sp c then rest l else Text c
  | DescriptionMark c => match description_list s sp c with None => Text c | _ => rest l end
  | TermMark c =>
      match description_list s sp c with
      | None => if paragraph_open s then Text c else rest l
      | _ => rest l
      end
  | c => c
  end.

(* C2-B-012, C2-B-024: the line is text of the open paragraph. *)
Definition lazy (s : state) (sp : split) (c : content) : bool :=
  paragraph_open s &&
  match unread sp, c with
  | [], Text _ => true
  | [], Marker _ _ interrupts =>
      negb (reaches_list (unowned sp)) && negb (interrupts && nests (owned sp))
  | [], _ => false
  | _, _ => true
  end.

(* n: the number of the line. *)
Definition open_block (s : state) (n : nat) (sp : split) (c : content) : state :=
  let outer := without_term (owned sp) ++ map (fun _ => Quote n) (unread sp) in
  let push f := State (outer ++ [f]) true 0 None in
  match c with
  | Blank =>
      match unread sp with
      | [] => State (owned sp) false (S (blanks s)) None
      | _ => State outer false 0 None
      end
  | Comment _ | Row _ => State outer false 0 None
  | Text _ => State outer true 0 None
  | Marker m k _ => push (Item m k (list_or (continued_list s (unowned sp) k) n) n)
  | Colons _ len =>
      match unread sp, innermost outer with
      | [], Some (Div opener _) =>
          if Nat.leb opener len then State (removelast outer) false 0 None
          else State (outer ++ [Div len n]) false 0 None
      | _, _ => State (outer ++ [Div len n]) false 0 None
      end
  | Backticks _ len => State outer false 0 (Some (Code len))
  | Percents _ len => State outer false 0 (Some (Hidden len))
  | TermMark m => State (owned sp ++ map (fun _ => Quote n) (unread sp) ++ [Term m (list_or (description_list s sp m) n) n]) true 0 None
  | DescriptionMark m => State (owned sp ++ [Description m (list_or (description_list s sp m) n) n]) true 0 None
  | FootnoteMark _ => State [Footnote n] true 0 None
  end.

(* A line outside opaque bodies. *)
Definition step_open (s : state) (n : nat) (l : line) (sp : split) : state :=
  match unread sp, rest l with
  | [], Comment _ => s
  | _, _ =>
      (* C2-B-071: a line the term's label does not take finds no paragraph. *)
      let ended := is_term (innermost (frames s)) && match unowned sp with [] => false | _ => true end in
      let s := State (frames s) (paragraph_open s && negb ended) (blanks s) None in
      let c := read_mark s l sp in
      if negb (match unread sp, c with [], Blank => true | _, _ => false end) && lazy s sp c
      then State (frames s) true 0 None
      else open_block s n sp c
  end.

Definition closes (b : body) (sp : split) (c : content) : bool :=
  match unread sp, b, c with
  | [], Hidden len, Percents _ len' => Nat.leb len len'
  | [], Code len, Backticks _ len' => Nat.leb len len' && match unowned sp with [] => true | _ => false end
  | _, _, _ => false
  end.

(* The container of an opaque body: a div has no marker of its own. *)
Fixpoint drop_body_container (reversed : list frame) : list frame :=
  match reversed with
  | Div _ _ :: outer => drop_body_container outer
  | _ :: outer => outer
  | [] => []
  end.

Definition step (s : state) (n : nat) (l : line) : state :=
  let sp := split_line s l in
  match opaque s with
  | None => step_open s n l sp
  | Some b =>
      if closes b sp (rest l) then State (frames s) false 0 None
      else match unowned sp with
      | [] => s
      | _ =>
          match unread sp, rest l with
          | [], Comment _ => State (rev (drop_body_container (rev (frames s)))) false 0 None
          | _, _ => step_open (State (frames s) false 0 None) n l sp
          end
      end
  end.

Inductive place :=
| InItem (list opened : nat) | InQuote (opened : nat) | InDiv (opened : nat)
| InDescription (list opened : nat) | InTerm (list opened : nat) | InFootnote (opened : nat)
| InCode | InComment.

Definition place_of (f : frame) : place :=
  match f with
  | Item _ _ list n => InItem list n
  | Quote n => InQuote n
  | Div _ n => InDiv n
  | Description _ list n => InDescription list n
  | Term _ list n => InTerm list n
  | Footnote n => InFootnote n
  end.

(* Where the text of the line ends up. Lines without text have no place, and a
   comment-only line has one in an opaque body alone. *)
Definition place_line (s : state) (l : line) : option (list place) :=
  let here := map place_of (frames s) in
  let held := match opaque s with
    | None => here | Some (Code _) => here ++ [InCode] | Some (Hidden _) => here ++ [InComment] end in
  match rest l with
  | Blank | Colons _ _ | Backticks _ _ | Percents _ _ => None
  | Comment _ => match opaque s with None => None | _ => Some held end
  | _ => Some held
  end.

Fixpoint places (s : state) (n : nat) (ls : list line) : list (option (list place)) :=
  match ls with
  | [] => []
  | l :: more => let next := step s n l in place_line next l :: places next (S n) more
  end.

Lemma walk_splits : forall p fs ms c,
  fs = owned (walk p fs ms c) ++ unowned (walk p fs ms c).
Proof.
  induction fs as [| f inner IH]; intros ms c; simpl; [reflexivity |].
  destruct (owns p f ms c) as [ms' |]; simpl; [| reflexivity].
  f_equal. apply IH.
Qed.

Definition is_quote (f : frame) : bool := match f with Quote _ => true | _ => false end.

(* C2-B-032: every owning quote takes one mark of the line. *)
Theorem quotes_take_marks : forall p fs ms c,
  length (filter is_quote (owned (walk p fs ms c))) + length (unread (walk p fs ms c)) = length ms.
Proof.
  induction fs as [| f inner IH]; intros ms c; simpl; [reflexivity |].
  destruct (owns p f ms c) as [ms' |] eqn:E; simpl; [| reflexivity].
  destruct f; simpl in E |- *;
    try match type of E with (if ?b then _ else _) = _ => destruct b end;
    try discriminate.
  2: destruct ms as [| m ms]; [discriminate |].
  all: injection E as <-; simpl; rewrite IH; reflexivity.
Qed.

Corollary unmarked_line_is_in_no_quote : forall p fs c,
  filter is_quote (owned (walk p fs [] c)) = [].
Proof.
  intros p fs c. apply length_zero_iff_nil.
  pose proof (quotes_take_marks p fs [] c). simpl in H. lia.
Qed.

(* C2-B-012 *)
Theorem lazy_text_closes_nothing : forall fs b n ms c,
  is_term (innermost fs) = false ->
  step (State fs true b None) n (Line ms (Text c)) = State fs true 0 None.
Proof.
  intros fs b n ms c H. unfold step, step_open, split_line, lazy. simpl. rewrite H. simpl.
  destruct (unread (walk true fs ms (Text c))); reflexivity.
Qed.

(* C2-B-025, C2-B-026 *)
Theorem text_stays_with_its_owners : forall fs b n ms c,
  frames (step (State fs false b None) n (Line ms (Text c))) =
  let sp := walk false fs ms (Text c) in
  without_term (owned sp) ++ map (fun _ => Quote n) (unread sp).
Proof.
  intros. unfold step, step_open, split_line, lazy. simpl.
  destruct (unread (walk false fs ms (Text c))); reflexivity.
Qed.

Lemma unmarked_line_leaves_no_marks : forall s c, unread (split_line s (Line [] c)) = [].
Proof.
  intros s c. apply length_zero_iff_nil.
  pose proof (quotes_take_marks (paragraph_open s) (frames s) [] c) as H.
  unfold split_line. simpl in *. lia.
Qed.

(* C2-B-137 *)
Theorem comment_line_unseen : forall s n c,
  opaque s = None -> step s n (Line [] (Comment c)) = s.
Proof.
  intros s n c H. unfold step. rewrite H. unfold step_open.
  rewrite unmarked_line_leaves_no_marks. reflexivity.
Qed.

(* C2-B-112 *)
Theorem owned_body_line_is_not_read : forall s n l b,
  opaque s = Some b -> unowned (split_line s l) = [] ->
  closes b (split_line s l) (rest l) = false -> step s n l = s.
Proof. intros s n l b Ho Hu Hc. unfold step. rewrite Ho, Hc, Hu. reflexivity. Qed.

(* C2-B-109 *)
Theorem closer_closes_no_container : forall s n l b,
  opaque s = Some b -> closes b (split_line s l) (rest l) = true ->
  frames (step s n l) = frames s /\ opaque (step s n l) = None.
Proof. intros s n l b Ho Hc. unfold step. rewrite Ho, Hc. split; reflexivity. Qed.

(* C2-B-111 *)
Theorem body_ends_with_its_container : forall s n ms c b,
  opaque s = Some b -> unowned (split_line s (Line ms (Text c))) <> [] ->
  opaque (step s n (Line ms (Text c))) = None.
Proof.
  intros s n ms c b Ho Hu. unfold step. rewrite Ho.
  replace (closes b _ _) with false by (unfold closes; simpl; destruct (unread _), b; reflexivity).
  destruct (unowned (split_line s (Line ms (Text c)))) eqn:E; [contradiction |].
  unfold step_open, lazy. simpl. destruct (unread (split_line s (Line ms (Text c)))); reflexivity.
Qed.

(* C2-B-020: without the quote mark, a marker cannot reach a list in the quote. *)
Theorem marker_outside_the_quote_is_text : forall q inner b n c k interrupts,
  is_term (innermost (Quote q :: inner)) = false ->
  step (State (Quote q :: inner) true b None) n (Line [] (Marker c k interrupts)) =
  State (Quote q :: inner) true 0 None.
Proof.
  intros q inner b n c k i H. unfold step, step_open, split_line.
  cbn [opaque paragraph_open frames marks rest walk owns unread unowned owned].
  rewrite H. cbn. rewrite andb_false_r. reflexivity.
Qed.

(* C2-B-235: the marker of an item around a div does not count inside it. *)
Theorem marker_in_a_div_is_text : forall m k' list opened len d b n c k interrupts,
  m < c ->
  step (State [Item m k' list opened; Div len d] true b None) n (Line [] (Marker c k interrupts)) =
  State [Item m k' list opened; Div len d] true 0 None.
Proof.
  intros m k' list opened len d b n c k i H. apply Nat.ltb_lt in H.
  unfold step, step_open, split_line, lazy. simpl. rewrite H. simpl.
  rewrite andb_false_r. reflexivity.
Qed.
