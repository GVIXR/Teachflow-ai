/**
 * English UI strings: the source catalog. Its shape defines `Messages`, so
 * every other locale must provide exactly these keys (checked at compile time).
 * Placeholders use `{name}` and are filled with `format()`.
 */
export const en = {
  app: {
    name: "TeachFlow AI",
  },
  validation: {
    required: "This field is required.",
    tooLong: "Must be {max} characters or fewer.",
    tooLongGeneric: "This value is too long.",
    notInteger: "Enter a whole number.",
    outOfRange: "Enter a value between {min} and {max}.",
    outOfRangeMax: "Enter {max} or fewer items.",
    outOfRangeGeneric: "This value is out of range.",
    invalidOption: "Choose one of the available options.",
    duplicate: "Remove duplicate entries.",
    invalidFormat: "Enter a valid format.",
    notAllowed: "This value is not allowed.",
    httpsRequired: "Cloud providers must use an HTTPS address.",
    loopbackRequired:
      "Local providers must point to this computer (localhost or 127.0.0.1).",
  },
  nav: {
    label: "Main navigation",
    breadcrumb: "Breadcrumb",
    groups: {
      workspace: "Workspace",
    },
    items: {
      dashboard: "Dashboard",
      marketplace: "Marketplace",
      plugins: "Available Plugins",
      resources: "My Resources",
      settings: "Settings",
      quizGenerator: "Quiz Generator",
    },
    switchToLight: "Switch to light theme",
    switchToDark: "Switch to dark theme",
  },
  plugins: {
    categories: {
      planning: "Planning",
      assessment: "Assessment",
      worksheets: "Worksheets",
    },
    status: {
      ready: "Ready",
      planned: "Planned",
    },
    open: "Open",
    openNamed: "Open {name}",
    notYet: "Not available yet",
    items: {
      "quiz-generator": {
        name: "Quiz Generator",
        description:
          "Turn a topic into a ready-to-use quiz with a mix of question types.",
      },
      "lesson-planner": {
        name: "Lesson Planner",
        description:
          "Build a structured plan for one lesson, from objectives to activities.",
      },
      "worksheet-maker": {
        name: "Worksheet Maker",
        description:
          "Create printable practice sheets tailored to your topic and grade.",
      },
      "rubric-generator": {
        name: "Rubric Generator",
        description:
          "Write grading criteria and performance levels for an assignment.",
      },
      "essay-grader": {
        name: "Essay Grader",
        description:
          "Draft rubric-based feedback on student essays for you to review.",
      },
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
    /** Each language in its own words, so it can be found from any other. */
    uiLocales: {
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
      description: "Pick up where you left off or start something new.",
      start: {
        title: "What are you teaching next?",
        body: "Give a plugin your topic and grade, review the draft it writes, then keep it in My Resources.",
        newQuiz: "New quiz",
        browse: "Browse marketplace",
      },
      costCloud: "Billed to your API account.",
      costLocal: "Free on this computer.",
      costAgent: "Uses your {vendor} account quota.",
      runner: {
        title: "Quizzes run with",
        loading: "Checking AI services…",
        cloud:
          "Your quiz request is sent to {name} over the internet. Billed to your API account.",
        local: "Your quiz request stays on this computer. Free to run locally.",
        agent:
          "Runs on this computer with your own {vendor} sign-in. Requests go to {vendor}'s cloud and use your {vendor} account quota.",
        none: "No AI service set up yet",
        noneHint:
          "Add a cloud service or a model on this computer before your first quiz.",
        loadError: "Could not check AI services.",
        retry: "Retry",
        setUp: "Set up AI services",
        change: "Change",
      },
      recent: {
        title: "Recent resources",
        viewAll: "View all",
        empty: "Nothing saved yet. Quizzes you accept appear here.",
        loadError: "Could not load your resources.",
      },
      yourPlugins: {
        title: "Your plugins",
        viewAll: "View available",
        planned: "{count} more are planned.",
        plannedLink: "See Marketplace",
      },
    },
    marketplace: {
      title: "Marketplace",
      description: "Plugins for everyday classroom prep.",
      count: "{ready} ready, {planned} planned",
      howTitle: "How a plugin works",
      steps: {
        topic: {
          title: "Your topic",
          body: "Say what you're teaching and for which grade.",
        },
        plugin: {
          title: "A plugin drafts it",
          body: "It runs on the AI service you chose in Settings.",
        },
        resource: {
          title: "You review and save",
          body: "Edit the draft, then keep it in My Resources.",
        },
      },
      browseTitle: "Browse plugins",
      browseCount: "{count} plugins",
    },
    plugins: {
      title: "Available Plugins",
      description: "Plugins ready to use on this computer.",
      heading: "Ready to use",
      count: "{count} ready",
      more: "More plugins are planned.",
      moreLink: "See Marketplace",
    },
    resources: {
      title: "My Resources",
      description: "Materials you created and saved.",
      emptyTitle: "Nothing saved yet",
      emptyBody:
        "Quizzes you accept in a plugin appear here, grouped by the day you last changed them.",
      emptyAction: "Open Quiz Generator",
      loadError: "Could not load your resources.",
      retry: "Retry",
      updated: "Updated {date}",
      openResource: "Open {title}",
      filters: {
        label: "Search and filter",
        search: "Search",
        searchPlaceholder: "Title or subject",
        kind: "Type",
        allKinds: "All types",
        language: "Language",
        allLanguages: "All languages",
        sort: "Sort by",
        reset: "Clear Filters",
        resultCount: "Resources: {count}",
        noResults: "No matching resources",
        noResultsBody: "Try other words, or clear the filters.",
        sorts: {
          "updated-desc": "Last changed",
          "updated-asc": "Longest unchanged",
          "created-desc": "Newest",
          "created-asc": "Oldest",
          "title-asc": "Title, A to Z",
          "title-desc": "Title, Z to A",
        },
      },
      groups: {
        today: "Today",
        yesterday: "Yesterday",
        week: "Last 7 days",
        month: "Last 30 days",
        older: "Older",
      },
      detail: {
        back: "Back to list",
        subject: "Subject",
        topic: "Topic",
        level: "Education Level",
        grade: "Grade",
        language: "Language",
        created: "Created",
        updated: "Last Updated",
        questions: "Questions ({count})",
        origin: "Origin",
        provider: "Provider",
        model: "Model",
        deleteButton: "Delete Resource",
        deleteConfirm: 'Delete "{title}"? This cannot be undone.',
        deleteConfirmAction: "Yes, delete",
        deleteCancel: "Cancel",
        deleteError: "Could not delete this resource.",
        loadError: "Could not load this resource.",
      },
      pagination: {
        label: "Pages",
        previous: "Previous",
        next: "Next",
      },
    },
    aiProviders: {
      title: "AI providers",
      description:
        "Cloud services and models on this computer that plugins can use. API keys stay in your system's secure storage.",
      advancedTitle: "Advanced: API key & local URL providers",
      advancedSummary:
        "Optional manual setup for OpenAI, Anthropic, OpenAI-compatible endpoints, or local Ollama servers.",
      back: "Back to AI services",
      cloudTitle: "Cloud",
      cloudHint: "Requests go over the internet to the service.",
      localTitle: "On this computer",
      localHint: "Requests stay on this computer.",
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
      deleteConfirmAction: "Yes, delete",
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
      removeApiKeyConfirm:
        "Remove the stored API key for this provider? Cloud requests will stop working until you add a new key.",
      removeApiKeyConfirmAction: "Yes, remove key",
      apiKeyLabel: "API Key",
      apiKeyPlaceholder: "Paste your API key here",
      saveApiKey: "Save Key",
      savingApiKey: "Saving…",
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
      testOutcomes: {
        connected: "Connected.",
        rateLimited:
          "The provider answers, but its usage limit is reached. Try again later.",
        missingKey: "No API key yet.",
        badKey: "The API key was rejected. Check it.",
        badRequest: "The provider rejected the request. Check the model name.",
        httpError: "The provider returned an error (HTTP {status}).",
        modelMissing:
          'The model "{model}" is not installed. Run ollama pull {model} or choose another model.',
        badModelList: "Could not read Ollama's model list.",
        timedOut: "The connection took too long.",
        unreachable:
          "Could not connect. Check the address, and that the service is running.",
        networkError: "Network error.",
        unsupported: "This protocol is not supported yet.",
      },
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
        modelFromOllama: "From Ollama",
        modelCustom: "Custom",
        modelPlaceholder: "e.g. {example}",
      },
      refreshModels: "Refresh",
      refreshModelsLabel: "Refresh Ollama model list",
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
      agents: {
        title: "Agent apps",
        description:
          "TeachFlow can run Codex or Antigravity on this computer, signed in with your own account. Your requests go to the vendor's cloud and count toward that account's usage limits. TeachFlow never sees your sign-in.",
        heading: "{name} by {vendor}",
        checkAgain: "Check Again",
        checking: "Checking…",
        loadError: "Could not check for agent apps.",
        installed: "Installed",
        notInstalled: "Not installed",
        notInstalledHint:
          "Install it from {vendor}, or set the path to the program below.",
        unsupported:
          "Found {path}, but TeachFlow can't run an npm .cmd file. Set the path to the program itself.",
        version: "Version",
        program: "Program",
        signIn: "Sign-in",
        signedIn: "Signed in",
        signInWithChatGpt: "Sign in with ChatGPT",
        signInHint:
          "Opens OpenAI's page in your browser. TeachFlow never sees your password.",
        signInWaiting:
          "Finish signing in in your browser, then come back here.",
        signInCancel: "Cancel Sign-in",
        signInError: "Could not sign in.",
        notSignedIn: "Not signed in. Run {command} in a terminal.",
        signInUnknown:
          "Can't be checked here. If a run fails, run {command} in a terminal to sign in.",
        pathLabel: "Program Path",
        pathHint: "Optional. Leave empty to find it automatically.",
        modelLabel: "Model",
        modelHint: "Optional. Leave empty to use the app's default model.",
        save: "Save Settings",
        saving: "Saving…",
        saved: "Settings saved.",
        saveError: "Could not save these settings.",
      },
      mcp: {
        title: "Use TeachFlow from Claude",
        description:
          "Claude Desktop and Claude Code can save quizzes to My Resources through TeachFlow's MCP server. TeachFlow doesn't change their settings: copy one of these into the app yourself. While connected, Claude can read and add your resources.",
        loadError: "Could not find TeachFlow's program file.",
        claudeCodeTitle: "Claude Code",
        claudeCodeHint: "Run this once in a terminal:",
        claudeDesktopTitle: "Claude Desktop",
        claudeDesktopHint:
          "Add this to claude_desktop_config.json (in Claude Desktop: Settings, Developer, Edit Config), then restart Claude Desktop:",
        copy: "Copy",
        copied: "Copied.",
        copyFailed: "Couldn't copy. Select the text and copy it yourself.",
      },
    },
    quizGenerator: {
      title: "Quiz Generator",
      description: "Create a quiz from any topic using AI.",
      sectionInput: "Quiz details",
      subjectLabel: "Subject",
      subjectPlaceholder: "e.g. Science, History, Mathematics",
      topicLabel: "Topic",
      topicPlaceholder: "e.g. The French Revolution",
      educationLevelLabel: "Education Level",
      gradeLabel: "Grade",
      questionCountLabel: "Number of Questions",
      questionTypesLabel: "Question Types",
      difficultyLabel: "Difficulty",
      outputLanguageLabel: "Output Language",
      learningObjectivesLabel: "Learning Objectives",
      learningObjectivesPlaceholder: "One objective per line (optional)",
      generate: "Generate Quiz",
      generatingWith: "Generating with {name}…",
      agentSlowHint:
        "Agent apps can take a minute or two. They stop after 5 minutes.",
      runWith: "Generate With",
      runWithHint:
        "Cloud providers receive your quiz request over the internet; local ones keep it on this computer.",
      runWithAgentHint:
        "Runs the agent app on this computer with your own sign-in. Your quiz request goes to its vendor's cloud and uses your account's usage limits.",
      runnerProvider: "{name}, {model} ({kind})",
      runnerAgent: "{name} by {vendor} (agent app, Cloud)",
      cancel: "Cancel",
      regenerate: "Regenerate",
      acceptAndSave: "Accept & Save",
      editQuestion: "Edit",
      reviewTitle: "Review Your Quiz",
      reviewDescription:
        "Check and edit the generated quiz before saving it as a resource.",
      question: "Question",
      of: "of",
      questionOf: "Question {index} of {total}",
      saving: "Saving…",
      showAnswerKey: "Show answer key",
      hideAnswerKey: "Hide answer key",
      correctLabel: "Correct",
      answerKeyHeading: "Teacher copy — Answer key included",
      answerLabel: "Answer:",
      explanationLabel: "Explanation:",
      studentLine: "Name: ___________________________    Date: _______________",
      copyTxt: "Copy text",
      copiedTxt: "Copied",
      copyFailed: "Could not copy. Try downloading the .txt file.",
      downloadStudentTxt: "Download .txt (Student)",
      downloadAnswerKeyTxt: "Download .txt (Answer key)",
      downloadPdf: "Download .pdf",
      downloadDocx: "Download .docx",
      exporting: "Exporting…",
      exportError: "Could not export this quiz.",
      pdfSymbolsError:
        "This quiz has symbols, such as √ or ≤, that the PDF can't show. Download the .docx file instead.",
      editDetails: "Edit details",
      generatedWith: "Generated with {name} · {model} ({kind})",
      cancelledTitle: "Generation cancelled",
      cancelledBody:
        "No quiz was saved. Your topic and settings are still intact.",
      fallbackConfirmTitle: "Primary AI service failed",
      fallbackConfirmBody:
        "{primary} could not finish this request. Would you like to try again using {fallback} ({model}, {kind}) instead?",
      fallbackCostCloud:
        "Requests will be sent over the internet to {fallback} and may incur API billing.",
      fallbackCostLocal:
        "Requests will stay on this computer using {fallback}.",
      fallbackConfirmAction: "Try with {fallback}",
      fallbackDeclineAction: "Stay on {primary}",
      acceptedTitle: "Quiz Saved",
      acceptedBody: "Your quiz was saved to My Resources.",
      goToResources: "Open My Resources",
      generateAnother: "Generate Another",
      noProvider: "No AI provider selected.",
      noProviderHint:
        "Add an AI service in Settings and set it as active, or install an agent app.",
      goToProviders: "Set up AI services",
      signedOut: "Sign in to {name} first.",
      signedOutHint:
        "Sign in with your {vendor} account. If your browser doesn't open, run {command} in a terminal, then reload. You can also add an API key in Settings, AI services.",
      noCredential: "API key required.",
      noCredentialHint:
        "Add an API key for the active provider in Settings, AI services.",
      providerError: "Could not reach the provider.",
      providerUnavailable:
        "The AI service is currently unavailable. Check your internet connection or local server, then try again.",
      credentialUnavailableError:
        "Secure storage is not available on this computer, so API keys cannot be read.",
      credentialFailedError:
        "The API key could not be accessed or rejected. Check your key in Settings, AI services.",
      invalidOutput:
        "The AI returned an unexpected response format. Try regenerating.",
      saveError: "Could not save the quiz.",
      unsupportedProtocol:
        "This provider uses a protocol that is not yet supported. Switch to OpenAI Compatible in provider settings.",
      openAiServices: "Open AI services",
      retrySave: "Retry Save",
      staleConfig:
        "A provider in your workflow routing no longer exists. Update it in Settings, AI services, or set an active provider.",
      fallbackBanner: "Using fallback: {name}",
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
      editor: {
        done: "Done",
        titleLabel: "Quiz title",
        editTitle: "Edit quiz title",
        editNumber: "Edit question {number}",
        removeNumber: "Remove question {number}",
        remove: "Remove",
        removed: "Question {number} was removed.",
        undo: "Undo",
        prompt: "Question text",
        options: "Answer options",
        optionsHint:
          "Select the correct answer. To remove it, mark another option as correct first.",
        option: "Option {letter}",
        markCorrect: "Mark option {letter} as correct",
        addOption: "Add Option",
        removeOption: "Remove option {letter}",
        answer: "Correct answer",
        newType: "New question type",
        add: "Add Question",
        total: "{count} of at most {max} questions",
        incomplete: "This question is not complete yet.",
        problems: "Some fields still need fixing before you can save.",
        discard: "Your edits to this quiz will be lost.",
        keep: "Keep Editing",
        discardAndRegenerate: "Discard and Regenerate",
        discardAndEditDetails: "Discard and Edit Details",
      },
    },
    device: {
      title: "This device",
      description: "Hardware specs and local AI capability for this computer.",
      refreshButton: "Refresh",
      refreshing: "Refreshing…",
      loadError: "Could not read device information.",
      retry: "Try Again",
      sections: {
        hardware: "Hardware",
        capability: "Local AI Capability",
        localSoftware: "Local AI Software",
        modelRecommendations: "Model Recommendations",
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
        tiers: [
          {
            label: "Not supported",
            description:
              "This device cannot run local AI models. Use cloud providers instead.",
          },
          {
            label: "Limited",
            description:
              "Very small models only (1–3B parameters). Expect slow answers.",
          },
          {
            label: "Capable",
            description:
              "Small to medium models (3–7B parameters). Reasonable speed with 4 or more threads.",
          },
          {
            label: "Strong",
            description:
              "Medium to large models (7–13B parameters). Good performance.",
          },
          {
            label: "Powerhouse",
            description:
              "Large models (30B parameters or more). Excellent local AI experience.",
          },
        ],
        factorTexts: {
          highMemoryPressure:
            "Less than 30% of the memory is free. Close other apps.",
          someMemoryPressure:
            "Only 30–40% of the memory is free. Consider closing apps in the background.",
          oneThread:
            "The CPU has one thread, so answers will be extremely slow. Local AI is not recommended.",
          twoThreads:
            "The CPU has two threads, so models above 3B parameters will be slow.",
          manyThreads: "8 or more CPU threads: good for local AI.",
          cpu32Bit: "32-bit CPU: most current models need 64-bit.",
          arm64:
            "ARM64 CPU. On Apple Silicon, Ollama can use the graphics chip (Metal).",
          slowCpu: "Slow CPU ({mhz} MHz): answers will be very slow.",
          gpu: "GPU acceleration available: {name}.",
          gpuTooOld:
            "{name} is too old to speed up AI models (SM {version}, 5.0 needed).",
          gpuUnclear:
            "{name} found, but it is unclear whether it can speed up AI models.",
        },
        estimateNote:
          "This is an estimate based on hardware specs. Actual performance depends on model quantization, Ollama version, and system conditions at runtime.",
        factors: "Factors considered:",
      },
      software: {
        ollama: "Ollama",
        lmStudio: "LM Studio",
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
        needs:
          "{params} parameters · at least {memory} GiB of memory · {threads} threads or more",
        notes: {
          "tinyllama:1.1b": "Fastest option; suitable for simple text tasks.",
          "gemma2:2b":
            "Google's efficient 2B model; good quality-to-size ratio.",
          "llama3.2:3b": "Meta's current small model; multilingual support.",
          "phi3:mini":
            "Microsoft's compact model; strong reasoning per parameter.",
          "qwen2.5:3b":
            "Multilingual including Indonesian; good for education tasks.",
          "mistral:7b":
            "Strong general-purpose 7B model; best for quality-focused use.",
          "llama3.1:8b":
            "Meta's current 8B flagship; best balance of quality and size.",
          "qwen2.5:7b":
            "Strong multilingual 7B; recommended for Indonesian content.",
          "mistral-nemo:12b": "12B with 128k context; for high-RAM devices.",
          "llama3.1:70b": "Requires GPU or ≥ 48 GiB RAM. Best quality.",
        },
        estimateDisclaimer:
          "Sizes estimated for Q4_K_M quantization at 4096-token context. Actual usage varies.",
      },
    },
    settings: {
      title: "Settings",
      description: "Appearance, AI services and this computer.",
      tabsLabel: "Settings sections",
      tabs: {
        general: "General",
        ai: "AI services",
        device: "This device",
      },
      appearance: {
        title: "Appearance",
        description:
          "Choose a theme for every page. System follows your computer.",
      },
      routingSaved: "Routing saved.",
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
        defaults: "Workflow defaults",
        interface: "Interface",
      },
      workflowRouting: {
        title: "Workflow routing",
        description:
          "Choose which AI provider each plugin uses. Without a choice here, a plugin uses your active provider.",
        workflowLabel: "Quiz Generator",
        primaryLabel: "Primary provider",
        fallbackLabel: "Fallback provider",
        primaryHint:
          "Override the global active provider for this workflow. Leave as default to use the global setting.",
        fallbackHint:
          "Offered if the primary provider is unavailable or has a server error. Nothing is sent to it until you agree. Must differ from primary.",
        globalDefault: "Global default",
        noFallback: "No fallback",
        staleWarning:
          "This provider no longer exists. Clear the selection to fix.",
        samePrimaryFallbackWarning:
          "Fallback cannot be the same as primary. It will be ignored.",
        localToCloudWarning:
          "Privacy note: your primary provider runs locally, while this fallback sends requests to a cloud service and may incur API billing.",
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
          description:
            "Changes right away. Generated content keeps using the output language above.",
          saveError: "Could not save the language.",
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
