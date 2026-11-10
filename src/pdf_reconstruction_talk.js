/**
 * PDF reconstruction — how a schedule row becomes Form · Formless · Fix.
 * Seals live here so sos_doctrine.js does not grow. PDF_RECONSTRUCTION.md
 * is the doctrine. Not PDF→BIM.
 */

export const PDF_RECONSTRUCTION_ONE_LINER =
  "A schedule row is a proposal for a named volume, a surface, a boundary, or a type, and it carries the cell it came from.";

export const PDF_RECONSTRUCTION_ROOM =
  "A room finish schedule row is a named volume plus its Formless surfaces: floor, base, wall, and ceiling finish codes, and heights when written.";

export const PDF_RECONSTRUCTION_OPENING =
  "A door or window schedule row is a Fix on the boundary between the two volumes it names. Leaf and frame read as Form. Its fire rating is a requirement on that boundary. No from/to reads location unread and stays unplaced.";

export const PDF_RECONSTRUCTION_WALL =
  "A wall type is a Formless partition type with thickness, layers, STC, and fire rating as written. A room or plan reference places it on that volume's boundary. No reference means the type exists, unplaced.";

export const PDF_RECONSTRUCTION_JOINERY =
  "A joinery, furniture, or fixture schedule row is a Form inside its named volume. Quantity only when written.";

export const PDF_RECONSTRUCTION_PATHWAY =
  "A schedule purpose is the original intent. The sheet and place are the first pathway's circumstance. A second justified pathway keeps that intent. A different intent stays original intent conflicts and does not replace the first. No purpose means no pathway.";

export const PDF_RECONSTRUCTION_UNCERTAINTY =
  "An open want is a question, assumptions, options, needed evidence, an owner, and a closure. A typed value the sheet did not write stays an assumption. Closure stays open. That assumption is not the approved value.";

export const PDF_RECONSTRUCTION_REQUIREMENT =
  "A claimed requirement keeps its source sheet, the revision written on that sheet, and the applicability the row named. A plan revision is not copied onto a sheet that wrote none. Conflicting sources stay visible. A millimetre is not an STC.";

export const PDF_RECONSTRUCTION_COMPONENT =
  "A reconstructed component keeps identity, purpose, location, geometry when authored, interfaces, and authored properties. The same mark on another boundary or in another role stays a second component. A missing property stays empty. A millimetre is not an STC.";

export const PDF_RECONSTRUCTION_MARK =
  "The schedule mark is the drawing-authored type, basis schedule mark. Rows that reference it are its instances. Never a STEP part. Never a STEP-library part_type_id.";

export const PDF_RECONSTRUCTION_PROPOSE =
  "Propose, never dispose. Every row carries source: file, page, sheet no, mark, and the cell or text it came from. A human Accepts in Decide.";

export const PDF_RECONSTRUCTION_WRONG =
  "Wrong is worse than missing. A row that names the wrong room, type, rating, or quantity is a regression even when counts rise.";

export const PDF_RECONSTRUCTION_DETERMINISTIC =
  "Table cells and regex cues supply the value. GLM may phrase an existing leftover cluster only. It never supplies a value, room, mark, quantity, count, or want.";

export const PDF_RECONSTRUCTION_UNITS =
  "STC is not millimetres. 60 min equals 1 hour. 0, %, and = stay unread. Two conflicting values stay named.";

export const PDF_RECONSTRUCTION_TYPICAL =
  "Typical times N only where the drawing states N. Never counted from repetition you inferred.";

export const PDF_RECONSTRUCTION_GEOMETRY =
  "Not PDF to BIM. No invented geometry, millimetres, rooms, or counts. A closed path may propose its area onto a room the finish schedule already named, with the sheet and layer it was drawn on. It never creates a room or a junction.";

export const PDF_RECONSTRUCTION_MODALITY =
  "No fourth modality. No classifier. Authored dfma_modality wins.";

export const PDF_RECONSTRUCTION_REVISION =
  "A later revision re-reads. A changed row names old versus new. Decisions on that row go stale.";

export const PDF_RECONSTRUCTION_OPEN_DECISIONS =
  "What a PDF Return pack contains, whether a schedule-mark type may feed Purchase Orders, OCR for a sheet with no text layer, and an owner-set climb cadence change, stay founder decisions. Name them. Do not build them.";

export const PDF_RECONSTRUCTION_RUNTIME_WANT =
  "A reconstruction want is a reading, never a verdict: room or mark, F (Form, Formless, or Fix), what is missing, source sheet and cell, and one first move. Counts per F, never a percent.";

export const PDF_RECONSTRUCTION_RUNTIME_KINDS =
  "Want kinds: location unread (no from/to), type unplaced, surface cell empty, quantity unwritten, requirement conflict, stale after revision, sheet unread (no text layer), cross-sheet mismatch.";

export const PDF_RECONSTRUCTION_RUNTIME_MOVE =
  "One first move each: a Decision Space row, Open RCD, or Pull the missing sheet.";

export const PDF_RECONSTRUCTION_RUNTIME_LOOP =
  "The runtime loop proposes one next reconstruction decision. Conflicts and stale rank first, then placement, then missing. A human Accepts or Skips. Never auto-approve. Never a value the sheet did not show. A human-supplied value is basis human with the decision id.";

export const PDF_RECONSTRUCTION_RUNTIME_CLIMB =
  "Climb seeds are machine proposals, never approvals, never spend, never as-built writes, never an override token. The climb note and climb_log.jsonl record them.";

export const PDF_RECONSTRUCTION_RUNTIME_GRAVITY =
  "On a bid with no geometry, FFF gravity reads reconstruction wants. A file is not classified into an F. Authored dfma_modality wins. No fourth modality. No sixth SOS rung. No new dashboard. Missing stays missing.";

export const PDF_RECONSTRUCTION_RUNTIME_SCALE =
  "Reconstruction stays in Process, never inside a gateway request. A project-sized set is measured for wall time and peak memory. The baseline may only improve.";
