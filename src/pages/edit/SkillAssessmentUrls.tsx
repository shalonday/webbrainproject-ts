import {
  Box,
  Button,
  List,
  ListItem,
  ListItemText,
  TextField,
} from "@mui/material";
import { useState } from "react";

interface SkillAssessmentUrlsProps {
  assessmentUrls: string[];
  onChange: (assessmentUrls: string[]) => void;
}

/**
 * Displays assessment URLs and lets users append validated HTTP(S) URLs.
 *
 * @param props - The current URLs and update callback.
 * @returns The assessment URL editor.
 */
function SkillAssessmentUrls({
  assessmentUrls,
  onChange,
}: SkillAssessmentUrlsProps) {
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState("");

  /** Validates and appends the pending URL. */
  function addUrl() {
    const trimmedUrl = url.trim();
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmedUrl);
    } catch {
      setUrlError("Enter a valid HTTP or HTTPS URL.");
      return;
    }

    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      setUrlError("Enter a valid HTTP or HTTPS URL.");
      return;
    }

    if (assessmentUrls.includes(trimmedUrl)) {
      setUrlError("This assessment URL has already been added.");
      return;
    }

    onChange([...assessmentUrls, trimmedUrl]);
    setUrl("");
    setUrlError("");
  }

  return (
    <>
      <List aria-label="Assessment URLs" dense>
        {assessmentUrls.map((assessmentUrl) => (
          <ListItem key={assessmentUrl} sx={{ overflowWrap: "anywhere" }}>
            <ListItemText primary={assessmentUrl} />
          </ListItem>
        ))}
      </List>
      <Box sx={{ alignItems: "flex-start", display: "flex", gap: 1 }}>
        <TextField
          error={Boolean(urlError)}
          fullWidth
          helperText={urlError}
          label="Assessment URL"
          onChange={(event) => {
            setUrl(event.target.value);
            setUrlError("");
          }}
          type="url"
          value={url}
        />
        <Button onClick={addUrl} sx={{ minHeight: 56 }} variant="outlined">
          Add
        </Button>
      </Box>
    </>
  );
}

export default SkillAssessmentUrls;
