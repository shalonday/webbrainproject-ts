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

interface EditSkillDialogProps {
  disabled: boolean;
  isNewSkill: boolean;
  node: WBNode;
  onClose: () => void;
  onDelete: () => void;
  onSave: (node: WBNode) => void;
}

/**
 * Creates the skill node represented by the editor's current draft.
 *
 * @param node - The original skill node.
 * @param isNewSkill - Whether the skill name can be changed.
 * @param name - The edited skill name.
 * @param assessmentUrls - The skill's current assessment URLs.
 * @returns The updated skill node.
 */
function createUpdatedSkillNode(
  node: WBNode,
  isNewSkill: boolean,
  name: string,
  assessmentUrls: string[],
): WBNode {
  return {
    ...node,
    name: isNewSkill ? name.trim() : node.name,
    ...(assessmentUrls.length > 0 ? { assessmentUrls } : {}),
  };
}

/**
 * Edits a skill name and appends assessment URLs.
 *
 * @param props - The selected skill and dialog callbacks.
 * @returns The skill editor dialog.
 */
function EditSkillDialog({
  disabled,
  isNewSkill,
  node,
  onClose,
  onDelete,
  onSave,
}: EditSkillDialogProps) {
  const [name, setName] = useState(node.name);
  const [assessmentUrls, setAssessmentUrls] = useState(
    node.assessmentUrls ?? [],
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  /** Saves the draft skill. */
  function save() {
    onSave(createUpdatedSkillNode(node, isNewSkill, name, assessmentUrls));
  }

  return (
    <Dialog fullWidth maxWidth="sm" onClose={onClose} open>
      <DialogTitle>Edit skill</DialogTitle>
      <DialogContent>
        <TextField
          disabled={!isNewSkill || disabled}
          fullWidth
          label="Skill name"
          margin="normal"
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <SkillAssessmentUrls
          assessmentUrls={assessmentUrls}
          onChange={setAssessmentUrls}
        />
      </DialogContent>
      <DialogActions>
        <Button
          color="error"
          disabled={disabled}
          onClick={() => setConfirmDelete(true)}
        >
          Delete skill
        </Button>
        <Button disabled={disabled} onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={disabled || !name.trim()}
          onClick={save}
          variant="contained"
        >
          Save
        </Button>
      </DialogActions>
      <Dialog
        aria-labelledby="delete-skill-title"
        onClose={() => setConfirmDelete(false)}
        open={confirmDelete}
      >
        <DialogTitle id="delete-skill-title">Delete skill?</DialogTitle>
        <DialogContent>
          Delete &quot;{node.name}&quot; and its relationships?
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
          <Button
            color="error"
            onClick={onDelete}
            variant="contained"
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}

export default EditSkillDialog;
