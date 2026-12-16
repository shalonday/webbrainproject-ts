import { Box, Container, Paper, Stack, Typography } from "@mui/material";

/**
 * Displays the placeholder sign-up page.
 *
 * @returns The sign-up page.
 */
function SignUp() {
  return (
    <Container maxWidth="sm">
      <Box
        sx={{
          alignItems: "center",
          display: "flex",
          justifyContent: "center",
          minHeight: "100vh",
          py: 4,
        }}
      >
        <Paper
          component="main"
          elevation={3}
          sx={{ maxWidth: 440, p: { xs: 3, sm: 4 }, width: "100%" }}
        >
          <Stack spacing={2}>
            <Typography component="h1" variant="h4">
              Sign up
            </Typography>
            <Typography color="text.secondary">
              Sign-up page coming soon.
            </Typography>
          </Stack>
        </Paper>
      </Box>
    </Container>
  );
}

export default SignUp;
