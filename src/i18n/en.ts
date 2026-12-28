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
    skipToContent: "Skip to main content",
    openMenu: "Open navigation",
    closeMenu: "Close navigation",
    groups: {
      workspace: "Workspace",
      setup: "Setup",
    },
    items: {
      dashboard: "Dashboard",
      tools: "Discover Tools",
      resources: "My Resources",
      aiProviders: "AI Providers",
      quizGenerator: "Quiz Generator",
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
      agy: "Antigravity CLI (agy)",
      "claude-code": "Claude Code CLI",
      codex: "OpenAI Codex CLI",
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
      description: "Prepare teaching materials with guided plugins.",
      gettingStarted: "Workspace status",
      recentResources: "Recent resources",
      openResourceHint:
        "Open My Resources to review full quizzes or manage saved materials.",
      actions: {
        openProviders: "Open AI Providers",
        openQuizGenerator: "Open Quiz Generator",
        browseTools: "Browse Tools",
        openResources: "Open My Resources",
      },
      statusUnavailable: "Could not read live workspace status.",
      steps: {
        connect: {
          title: "Connect an AI provider or CLI agent",
          body: "Choose a cloud service, a local Ollama model, or a CLI cloud agent. You decide where your content is sent.",
          ready: "Ready — using {name}",
          needsSetup:
            "{count} provider configured — set active or add an API key",
          empty: "No provider configured yet — open AI Providers to connect",
        },
        pickTool: {
          title: "Browse & pick a plugin tool",
          body: "Start from a classroom task in Discover Tools or launch the bundled Quiz Generator directly.",
          ready: "{count} bundled plugin ready (Quiz Generator)",
        },
        review: {
          title: "Review, edit, and save",
          body: "Check generated questions and answer keys, then save them to My Resources.",
          hasItems: "{count} saved resources in your library",
          empty: "No saved resources yet — generate a quiz to get started",
        },
      },
      notAvailable: "Not available yet",
    },
    tools: {
      title: "Discover Tools",
      description:
        "Browse classroom plugins. Bundled tools run directly; marketplace plugins expand over time.",
      filters: {
        label: "Filter plugins",
        all: "All ({count})",
        installed: "Installed ({count})",
        comingSoon: "Coming soon ({count})",
      },
      badges: {
        installed: "Installed",
        bundled: "Bundled",
        comingSoon: "Coming soon",
        requiresBackend: "Backend plugin support pending",
      },
      openTool: "Open Tool",
      connectProvider: "Connect AI Provider",
      providerReady: "Active provider: {name}",
      providerMissing:
        "Add or activate an AI provider in AI Providers before running tools.",
      catalog: {
        quizGenerator: {
          title: "Quiz Generator",
          category: "Assessment",
          description:
            "Generate multiple-choice, true/false, short-answer, and essay questions by subject, grade, and learning objectives.",
        },
        essayFromPdf: {
          title: "Essay Builder from PDF",
          category: "Writing & Reading",
          description:
            "Upload a .pdf reading or handout and generate structured essay prompts and grading guidance.",
        },
        lessonBrainstorm: {
          title: "Lesson Idea Brainstormer",
          category: "Lesson Planning",
          description:
            "Turn curriculum topics and classroom constraints into engaging teaching activities and discussion prompts.",
        },
        presentationMaker: {
          title: "Slide Deck Creator",
          category: "Presentations",
          description:
            "Outline and export classroom PowerPoint presentations directly from your lesson materials.",
        },
      },
      emptyTitle: "No tools yet",
      emptyBody:
        "Tools arrive once an AI provider can be connected. Each one walks you through a single teaching task.",
    },
    resources: {
      title: "My Resources",
      description: "Materials you created and saved.",
      emptyTitle: "Nothing saved yet",
      emptyBody: "Results you save from a tool appear here.",
      openQuizGenerator: "Open Quiz Generator",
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
        showAnswerKey: "Show answer key",
        hideAnswerKey: "Hide answer key",
        answerLabel: "Answer:",
        explanationLabel: "Explanation:",
        correctAnswerTag: "Correct",
        copyMarkdown: "Copy Markdown",
        copiedMarkdown: "Copied Markdown",
        copyError: "Could not copy to clipboard.",
        printQuiz: "Print",
        origin: "Origin",
        provider: "Provider",
        model: "Model",
        deleteButton: "Delete Resource",
        deleting: "Deleting…",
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
      deleting: "Deleting…",
      deleteConfirm: 'Delete "{name}"? This cannot be undone.',
      deleteError: "Could not delete this provider.",
      active: "Active",
      setActive: "Use as active provider",
      unsetActive: "Remove as active provider",
      setActiveError: "Could not update active provider.",
      credentialStored: "API key stored",
      credentialNone: "No API key",
      credentialNotRequired: "No credential needed",
      addApiKey: "Add API Key",
      addApiKeyHint:
        "Stored in your system's secure keyring right after saving this provider.",
      addApiKeyOptionalHint:
        "Optional now—you can enter your API key here or add it later.",
      setActiveOnSave: "Use as active provider right after saving",
      presetsLabel: "Quick Presets",
      presetsHint:
        "Choose a provider preset to fill standard settings, or configure manually below.",
      switchToGeminiPreset: "Switch to Gemini (OpenAI Compatible)",
      replaceApiKey: "Replace API Key",
      removeApiKey: "Remove API Key",
      removeApiKeyConfirm: 'Remove the stored API key for "{name}"?',
      apiKeyLabel: "API Key",
      apiKeyPlaceholder: "Paste your API key here",
      saveApiKey: "Save Key",
      savingApiKey: "Saving…",
      removingApiKey: "Removing…",
      apiKeySaved: "API key saved.",
      apiKeyRemoved: "API key removed.",
      apiKeySaveError: "Could not save the API key.",
      apiKeyCleared:
        "Provider saved. Its API key was removed because the provider type or URL changed. Add the key for the new address.",
      apiKeyRemoveError: "Could not remove the API key.",
      credentialUnavailable:
        "Secure storage is not available on this system. Cloud providers requiring API keys cannot be used.",
      testConnection: "Test Connection",
      testingConnection: "Testing…",
      hubTitle: "AI Provider Hub",
      configureProvider: "Configure",
      testConnectionHint:
        "Connection testing will be available in a future update.",
      protocolGroups: {
        http: "API & Local Servers",
        cli: "CLI Cloud Agents (Headless)",
      },
      stats: {
        providerSingular: "Provider",
        providerPlural: "Providers",
        activeProvider: "Active Provider",
        cloud: "Cloud",
        local: "Local",
      },
      cliBadge: "CLI Headless",
      cliSessionStatus: "Uses logged-in CLI session (headless mode)",
      cliNoScrapingNote:
        "Prompts are passed to your already logged-in {command} CLI in headless mode. TeachFlow AI never reads or scrapes CLI auth tokens.",
      cliCommandLabel: "CLI Command Override (Optional)",
      cliCommandHint:
        "Leave blank to use default `{command}`, or enter a custom executable path.",
      cliConnectionPending:
        "CLI connection testing and execution await the Rust backend runner.",
      cliBackendSaveNotice:
        "CLI provider UI is ready, but this build's Rust backend does not yet store CLI protocols. Saving will work once the backend CLI connector is added.",
      fields: {
        label: "Name",
        protocol: "Protocol",
        kind: "Type",
        baseUrl: "Base URL",
        model: "Model",
        id: "Provider ID",
        modelSource: "Model Source",
        suggestedModel: "Suggested Model",
        customModel: "Custom Model ID",
      },
      hints: {
        baseUrlCloud: "Must use HTTPS, e.g. https://api.openai.com/v1",
        baseUrlLocal:
          "Must point to this computer, e.g. http://localhost:11434",
        id: "Generated automatically from the provider name.",
        geminiNotSupported:
          "Native Gemini protocol is not yet supported. Use OpenAI Compatible with the Gemini OpenAI-compatible endpoint (https://generativelanguage.googleapis.com/v1beta/openai).",
        geminiProtocolWarning:
          "Google Gemini native protocol is not yet supported. Add an OpenAI Compatible provider with Base URL https://generativelanguage.googleapis.com/v1beta/openai to use Gemini instead.",
        customModelHint:
          "Enter any model ID supported by your provider. This overrides the suggested model selection.",
        ollamaModelsLoading: "Loading available models…",
        ollamaModelsError: "Could not load models from Ollama.",
        ollamaModelsEmpty:
          "No models found. Pull a model with: ollama pull llama3",
      },
    },
    quizGenerator: {
      title: "Quiz Generator",
      description: "Create a quiz from any topic using AI.",
      sectionInput: "Quiz Parameters",
      subjectLabel: "Subject",
      subjectPlaceholder: "e.g. Science, History, Mathematics",
      topicLabel: "Topic",
      topicPlaceholder: "e.g. The French Revolution",
      educationLevelLabel: "Education Level",
      gradeLabel: "Grade",
      questionCountLabel: "Number of Questions",
      questionCountHint: "Choose between 1 and 50 questions.",
      questionTypesLabel: "Question Types",
      questionTypeMinHint: "At least one question type must stay selected.",
      difficultyLabel: "Difficulty",
      outputLanguageLabel: "Output Language",
      learningObjectivesLabel: "Learning Objectives",
      learningObjectivesPlaceholder: "One objective per line (optional)",
      generate: "Generate Quiz",
      generating: "Generating…",
      cancel: "Cancel",
      regenerate: "Regenerate",
      acceptAndSave: "Accept & Save",
      savingQuiz: "Saving…",
      editQuestion: "Edit",
      doneEditing: "Done",
      editParameters: "Edit Parameters",
      quizTitleLabel: "Quiz Title",
      questionPromptLabel: "Question Prompt",
      correctOptionLabel: "Correct answer",
      reviewValidationError:
        "Check that the quiz title and every question prompt/answer are filled in before saving.",
      reviewTitle: "Review Your Quiz",
      reviewDescription:
        "Check the generated quiz before saving it as a resource.",
      question: "Question",
      of: "of",
      acceptedTitle: "Quiz Saved",
      acceptedBody: "Your quiz was saved to Resources.",
      goToResources: "Go to Resources",
      generateAnother: "Generate Another",
      noProvider: "No AI provider selected.",
      noProviderHint:
        "Go to AI Providers to configure a provider and set it as active.",
      goToProviders: "Go to AI Providers",
      goToSettings: "Go to Settings",
      noCredential: "API key required.",
      noCredentialHint:
        "Add an API key for the active provider in AI Provider settings.",
      providerError: "Could not reach the provider.",
      invalidOutput:
        "The AI returned an unexpected response format. Try regenerating.",
      saveError: "Could not save the quiz.",
      unsupportedProtocol:
        "This provider protocol is not yet supported by the backend. Switch to OpenAI, Anthropic, Ollama, or OpenAI Compatible for now.",
      retrySave: "Retry Save",
      staleConfig:
        "A provider in your Workflow Routing settings no longer exists. Update routing in Settings or set a global active provider.",
      fallbackBanner: "Using fallback: {name}",
      fallbackConsent:
        "Your local provider failed, so nothing was generated. You can try again, or send this request to {name}, a cloud service. Nothing is sent there unless you choose to.",
      fallbackSend: "Send to {name}",
      fallbackSuccess: "Generated with fallback provider",
      retryHint: "Try again or choose a different provider.",
      answerTrue: "True",
      answerFalse: "False",
      sampleAnswerLabel: "Sample answer:",
      guidanceLabel: "Guidance:",
      difficultyOptions: {
        easy: "Easy",
        medium: "Medium",
        hard: "Hard",
        mixed: "Mixed",
      },
      questionTypeLabels: {
        "multiple-choice": "Multiple Choice",
        "true-false": "True / False",
        "short-answer": "Short Answer",
        essay: "Essay",
      },
    },
    device: {
      title: "This Device",
      description:
        "See whether this computer can run local AI or connect a cloud or CLI agent.",
      refreshButton: "Refresh",
      refreshing: "Refreshing…",
      refreshedStatus: "Device information updated.",
      loadError: "Could not read device information.",
      softwareLoadError: "Could not check local AI software status.",
      retry: "Try Again",
      sections: {
        hardware: "Hardware Details",
        capability: "Local AI Verdict",
        localSoftware: "Local AI & Agent Setup",
        modelRecommendations: "Recommended Offline Models",
      },
      hardware: {
        cpu: "CPU",
        cores: "cores",
        threads: "threads",
        ram: "RAM",
        available: "available",
        swap: "Swap",
        gpu: "GPU",
        vram: "VRAM",
        computeCapability: "Compute Capability",
        gpuAcceleration: "LLM Acceleration",
        accelerationYes: "Estimated available (SM ≥ 5.0)",
        accelerationNo: "Not available",
        accelerationUnknown: "Unknown",
        storage: "Storage",
        free: "free",
        os: "Operating System",
        kernel: "Kernel",
        arch: "Architecture",
        unknown: "—",
        detectedVia: "Detected via",
      },
      capability: {
        tier0: "Not Supported for Local AI",
        tier1: "Limited",
        tier2: "Capable",
        tier3: "Strong",
        tier4: "Powerhouse",
        estimateNote:
          "This is an estimate based on your available memory and processor. Actual speed depends on the model you install.",
        factors: "Factors considered:",
        verdictReady: "Ready for local offline AI",
        verdictCloud: "Cloud or CLI agents recommended",
      },
      software: {
        ollama: "Ollama",
        lmStudio: "LM Studio",
        cliAgents: "CLI Cloud Agents",
        cliAgentsHint:
          "Use logged-in agy, Claude Code, or Codex CLI via AI Providers.",
        configureCli: "Configure CLI Agent",
        connectOllama: "Connect Ollama",
        connectLmStudio: "Connect LM Studio",
        running: "Running",
        notFound: "Not found",
        timeout: "Not responding (timeout)",
        error: "Error",
        installHint:
          "Ollama is not running. Install from ollama.com and run: ollama pull llama3.2",
      },
      models: {
        comfortable: "Comfortable",
        possible: "Possible (tight)",
        notRecommended: "Not Recommended",
        comfortableHint:
          "Should run with 25% RAM headroom. Low risk of swapping.",
        possibleHint:
          "Fits in available RAM but no headroom. May swap under load.",
        notRecommendedHint:
          "Does not fit in currently available RAM or requires more CPU threads.",
        pullCommand: "ollama pull",
        tightModelsToggle: "Show tight-fit models ({count})",
        estimateDisclaimer:
          "Estimated for compact 4-bit models. Actual memory usage varies by model version.",
      },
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
      themeLabel: "Theme",
      themeMode: {
        light: "Light",
        dark: "Dark",
        system: "System",
      },
      sections: {
        defaults: "Workflow Defaults",
        interface: "Interface",
      },
      workflowRouting: {
        title: "Workflow Routing",
        description:
          "Configure which AI provider handles each tool. Falls back to your global active provider when no override is set.",
        workflowLabel: "Quiz Generator",
        primaryLabel: "Primary provider",
        fallbackLabel: "Fallback provider",
        primaryHint:
          "Override the global active provider for this workflow. Leave as default to use the global setting.",
        fallbackHint:
          "Automatically retried if the primary provider fails due to availability or server errors. Must differ from primary.",
        globalDefault: "Global default",
        noFallback: "No fallback",
        staleWarning:
          "This provider no longer exists. Clear the selection to fix.",
        samePrimaryFallbackWarning:
          "Fallback cannot be the same as primary. It will be ignored.",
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
  validation: {
    required: "This field is required.",
    tooLong: "Must be {max} characters or fewer.",
    tooLongItem: "Item {index} must be {max} characters or fewer.",
    notInteger: "Please enter a whole number.",
    outOfRange: "Enter a value between {min} and {max}.",
    tooManyItems: "Enter at most {max} items.",
    invalidOption: "Please select a valid option.",
    duplicate: "Duplicate entries are not allowed.",
    invalidFormat: "Please enter a valid value format.",
    notAllowed: "This value is not allowed here.",
    httpsRequired: "Cloud provider URLs must start with https://.",
    loopbackRequired:
      "Local provider URLs must point to this computer (localhost or 127.0.0.1).",
  },
};

export type Messages = typeof en;
