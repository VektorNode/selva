---
'@selvajs/visualization': patch
'@selvajs/selva': patch
---

Curves under a surface no longer show through it from a distance, such as engraving on a part covered by another sheet. Curves now draw 1 px wide by default, as in Rhino, unless the item sets its own width. Surfaces are also pushed back in depth only while edge lines are shown.
