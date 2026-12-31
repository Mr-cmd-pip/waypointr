# Landmark and location search audit

## Behavior

Search normalizes names, uses exact/prefix/token matching and bounded typo matching, and adds aliases for common institutions and Cebu place names. Nearby relevance is applied only when a caller supplies an explicit nearby coordinate. Duplicate representations at the same normalized name/coordinate are collapsed; distinct same-name places are retained with descriptive coordinate/locality detail where available.

The Phase 4 additions cover CIT-U/CIT University/Cebu Institute of Technology, USC campuses, USJ-R variants, IT Park, SM Cebu/SM City Cebu, Ayala, Fuente, Carbon, terminals, and airport. These are aliases/matching aids, not source data for new services.

## Findings

- Exact “Colon Street” resolves to the downtown Colon Obelisk fixture. Bare “Colon” has multiple meanings and must remain a user choice; it is not silently forced to the downtown location.
- The previous unsupported-destination test string is absent from the index. It is recorded as insufficient data, rather than substituting another point.
- Ambiguous or unresolved text is separated from graph unavailability in the 169-row scenario audit.

## Limits

The static index is only as complete as the current places, landmarks, and named non-derived stops. Search confidence does not imply transport coverage. Municipality/barangay details are not complete for every record; coordinate-based detail is not a substitute for a verified locality. There is no online geocoder or automatic “near me” ranking unless the user grants location and the caller provides coordinates.
