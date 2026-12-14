/**
 * English UI strings: the source catalog. Its shape defines `Messages`, so
 * every other locale must provide exactly these keys (checked at compile time).
 * Placeholders use `{name}` and are filled with `format()`.
 */
export const en = {
  app: {
    name: "TeachFlow AI",
  },
  nav: {
    label: "Main navigation",
    groups: {
      workspace: "Workspace",
      setup: "Setup",
    },
    items: {
      dashboard: "Dashboard",
      tools: "Discover Tools",
      resources: "My Resources",
      aiProviders: "AI Providers",
      device: "This Device",
      settings: "Settings",
    },
  },
  labels: {
    educationLevels: {
      primary: "Primary (Grades 1–6)",
      "lower-secondary": "Lower Secondary (Grades 7–9)",
      "upper-secondary": "Upper Secondary (Grades 10–12)",
      vocational: "Vocational (Grades 10–12)",
    },
    outputLanguages: {
      en: "English",
      id: "Bahasa Indonesia",
    },
    resourceKinds: {
      quiz: "Quiz",
    },
    providerKinds: {
      cloud: "Cloud",
      local: "Local",
    },
    protocols: {
      openai: "OpenAI",
      anthropic: "Anthropic",
      gemini: "Google Gemini",
      "openai-compatible": "OpenAI Compatible",
      ollama: "Ollama",
    },
    questionTypes: {
      "multiple-choice": "Multiple Choice",
      "true-false": "True/False",
      "short-answer": "Short Answer",
      essay: "Essay",
    },
  },
  pages: {
    dashboard: {
      title: "Dashboard",
      description: "Prepare teaching materials with guided tools.",
      gettingStarted: "Getting started",
      steps: {
        connect: {
          title: "Connect an AI provider",
          body: "Choose a cloud service or a model running on this computer. You decide where your content is sent.",
        },
        pickTool: {
          title: "Pick a tool",
          body: "Start from a task, such as a quiz or a lesson plan, and fill in the details step by step.",
        },
        review: {
          title: "Review and save",
          body: "Edit the result, then save it to your resources or export it.",
        },
      },
      notAvailable: "Not available yet",
    },
    tools: {
      title: "Discover Tools",
      description:
        "Guided tools for quizzes, lesson plans, rubrics and worksheets.",
      emptyTitle: "No tools yet",
      emptyBody:
        "Tools arrive once an AI provider can be connected. Each one walks you through a single teaching task.",
    },
    resources: {
      title: "My Resources",
      description: "Materials you created and saved.",
      emptyTitle: "Nothing saved yet",
      emptyBody: "Results you save from a tool appear here.",
      loadError: "Could not load your resources.",
      retry: "Retry",
      updated: "Updated {date}",
      detail: {
        back: "Back to list",
        subject: "Subject",
        topic: "Topic",
        level: "Education Level",
        grade: "Grade",
        language: "Language",
        created: "Created",
        updated: "Last Updated",
        questions: "{count} questions",
        origin: "Origin",
        provider: "Provider",
        model: "Model",
        deleteButton: "Delete Resource",
        deleteConfirm: 'Delete "{title}"? This cannot be undone.',
        deleteError: "Could not delete this resource.",
        loadError: "Could not load this resource.",
      },
      pagination: {
        previous: "Previous",
        next: "Next",
      },
    },
    aiProviders: {
      title: "AI Providers",
      description: "Services and local models TeachFlow AI can use.",
      emptyTitle: "No provider connected",
      emptyBody:
        "Add a provider to use AI-powered tools. API keys are stored in your system's secure storage, never in plain files.",
      sections: {
        identity: "Provider",
        credential: "Credential",
        activeProvider: "Active Provider",
      },
      providerNotFound: "Provider not found.",
      addProvider: "Add Provider",
      editProvider: "Edit Provider",
      retry: "Retry",
      loadError: "Could not load your providers.",
      save: "Save",
      saving: "Saving…",
      saved: "Provider saved.",
      saveError: "Could not save this provider.",
      cancel: "Cancel",
      deleteProvider: "Delete Provider",
      deleteConfirm: "Delete this provider? This cannot be undone.",
      deleteError: "Could not delete this provider.",
      active: "Active",
      setActive: "Use as active provider",
      unsetActive: "Remove as active provider",
      setActiveError: "Could not update active provider.",
      credentialStored: "API key stored",
      credentialNone: "No API key",
      credentialNotRequired: "No credential needed",
      addApiKey: "Add API Key",
      addApiKeyHint: "Save the provider first, then add your API key.",
      replaceApiKey: "Replace API Key",
      removeApiKey: "Remove API Key",
      apiKeyLabel: "API Key",
      apiKeyPlaceholder: "Paste your API key here",
      saveApiKey: "Save Key",
      savingApiKey: "Saving…",
      apiKeySaved: "API key saved.",
      apiKeyRemoved: "API key removed.",
      apiKeySaveError: "Could not save the API key.",
      apiKeyRemoveError: "Could not remove the API key.",
      credentialUnavailable:
        "Secure storage is not available on this system. Cloud providers requiring API keys cannot be used.",
      testConnection: "Test Connection",
      testConnectionHint:
        "Connection testing will be available in a future update.",
      fields: {
        label: "Name",
        protocol: "Protocol",
        kind: "Type",
        baseUrl: "Base URL",
        model: "Model",
        id: "Provider ID",
      },
      hints: {
        baseUrlCloud:
          "Must use HTTPS, e.g. https://api.openai.com/v1",
        baseUrlLocal:
          "Must point to this computer, e.g. http://localhost:11434",
        id: "Generated automatically from the provider name.",
      },
    },
    device: {
      title: "This Device",
      description: "What this computer can run locally.",
      emptyTitle: "Device check not available yet",
      emptyBody:
        "This page will show whether local models are practical on this computer.",
    },
    settings: {
      title: "Settings",
      description: "Preferences for TeachFlow AI.",
      loadError: "Could not load your preferences.",
      saveError: "Could not save your preferences.",
      saved: "Preferences saved.",
      save: "Save",
      saving: "Saving…",
      retry: "Retry",
      sections: {
        defaults: "Workflow Defaults",
        interface: "Interface",
      },
      fields: {
        defaultOutputLanguage: {
          label: "Output language",
          description: "Language for generated content in new tools.",
        },
        defaultEducationLevel: {
          label: "Education level",
          description:
            "Pre-filled in new tools. You can always change it per tool.",
          none: "Not set",
        },
        uiLocale: {
          label: "Interface language",
          description: "Only English is available for now.",
        },
      },
    },
  },
  states: {
    loading: "Loading…",
    errorTitle: "Something went wrong",
    errorBody: "This page stopped working. Reload to try again.",
    errorDetails: "Error details",
    reload: "Reload",
  },
};

export type Messages = typeof en;
