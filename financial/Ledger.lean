import Lean
namespace Paper
-- q and fill price are integers in a common tick convention. No rounding model.
theorem nonnegativeCash (cash value fee : Int) (ok : value + fee ≤ cash) :
    0 ≤ cash - value - fee := by omega

theorem entryAtMark (cash q price fee : Int) :
    (cash - q * price - fee) + q * price = cash - fee := by omega

theorem roundTrip (cash q entry exitPx fee1 fee2 : Int) :
    (cash - q * entry - fee1) + q * exitPx - fee2 =
      cash + (q * exitPx - q * entry) - (fee1 + fee2) := by omega

def admit (seen : List Nat) (id : Nat) : Option (List Nat) :=
  if id ∈ seen then none else some (id :: seen)

theorem rejectDuplicate (seen : List Nat) (id : Nat) :
    admit (id :: seen) id = none := by simp [admit]

#print axioms nonnegativeCash
#print axioms entryAtMark
#print axioms roundTrip
#print axioms rejectDuplicate
end Paper
