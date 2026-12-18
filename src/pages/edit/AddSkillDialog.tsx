import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";
import { useState } from "react";

import type { WBNode } from "../../types/types";
import SkillAssessmentUrls from "./SkillAssessmentUrls";

export type SkillRelationship = "prerequisite" | "objective";

interface AddSkillDialogProps {
  disabled: boolean;
  existingSkillNames: string[];
  relationship: SkillRelationship;
  onClose: () => void;
  onSave: (node: WBNode) => void;
}

/**
 * Creates a new skill and collects its assessment URLs.
 *
 * @param props - The relationship, existing names, and dialog callbacks.
 * @returns The add-skill dialog.
 */
function AddSkillDialog({
  disabled,
  existingSkillNames,
  relationship,
  onClose,
  onSave,
}: AddSkillDialogProps) {
  const [name, setName] = useState("");
  const [assessmentUrls, setAssessmentUrls] = useState<string[]>([]);
  const [nameError, setNameError] = useState("");

  /** Validates and saves the new skill node. */
  function save() {
    const trimmedName = name.trim();
    if (
      existingSkillNames.some(
        (existingName) =>
          existingName.toLocaleLowerCase() === trimmedName.toLocaleLowerCase(),
      )
    ) {
      setNameError("A skill with this name is already in the graph.");
      return;
    }

    onSave({
      ...(assessmentUrls.length > 0 ? { assessmentUrls } : {}),
      name: trimmedName,
      type: "skill",
      uuid: `candidate-skill:${crypto.randomUUID()}`,
    });
  }

  return (
    <Dialog fullWidth maxWidth="sm" onClose={onClose} open>
      <DialogTitle>
        Add {relationship === "prerequisite" ? "prerequisite" : "objective"}{" "}
        skill
      </DialogTitle>
      <DialogContent>
        <TextField
          error={Boolean(nameError)}
          fullWidth
          helperText={nameError}
          label="Skill name"
          margin="normal"
          onChange={(event) => {
            setName(event.target.value);
            setNameError("");
          }}
          value={name}
        />
        <SkillAssessmentUrls
          assessmentUrls={assessmentUrls}
          onChange={setAssessmentUrls}
        />
      </DialogContent>
      <DialogActions>
        <Button disabled={disabled} onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={disabled || !name.trim()}
          onClick={save}
          variant="contained"
        >
          Add skill
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default AddSkillDialog;
