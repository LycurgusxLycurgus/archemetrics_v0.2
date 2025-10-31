document.addEventListener('DOMContentLoaded', () => {
    // Function to fetch multiple JSON files
    const fetchJSON = (path) => fetch(path).then(response => response.json());

    // Paths to your JSON files
    const dataPaths = {
        questions: 'scripts/data.json',
        pdfTextData: 'scripts/texts/pdfTextData.json',
        archetypeTextData: 'scripts/texts/archetypeTextData.json',
        dominantRecessiveTextData: 'scripts/texts/dominantRecessiveTextData.json',
        attractionTextData: 'scripts/texts/attractionTextData.json',
        soloDuoTextData: 'scripts/texts/soloDuoTextData.json'
    };

    // Fetch all JSON files concurrently
    Promise.all([
        fetchJSON(dataPaths.questions),
        fetchJSON(dataPaths.pdfTextData),
        fetchJSON(dataPaths.archetypeTextData),
        fetchJSON(dataPaths.dominantRecessiveTextData),
        fetchJSON(dataPaths.attractionTextData),
        fetchJSON(dataPaths.soloDuoTextData)
    ])
    .then(([jsonData, pdfTextData, archetypeTextData, dominantRecessiveTextData, attractionTextData, soloDuoTextData]) => {
        class ArchemetricsApp extends HTMLElement {
            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this.currentStep = 0;
                this.sections = Object.keys(jsonData);
                this.questions = [];
                this.questionLookup = new Map();
                this.state = {
                    responses: new Map(),
                    errors: new Map()
                };
                this.sectionMetadata = this.buildSectionMetadata(jsonData);
                this.pdfTextData = pdfTextData;
                this.archetypeTextData = archetypeTextData;
                this.dominantRecessiveTextData = dominantRecessiveTextData;
                this.attractionTextData = attractionTextData;
                this.soloDuoTextData = soloDuoTextData;
                this.generateQuestions(jsonData);
                this.renderApp();
            }

            buildSectionMetadata(data) {
                const metadata = {};
                Object.entries(data).forEach(([sectionName, sectionData]) => {
                    const info = sectionData["Discomfort and Archetypical Roles"] || sectionData["Comfort and Archetypical Roles"] || {};
                    metadata[sectionName] = info;
                });
                return metadata;
            }

            generateQuestions(jsonData) {
                Object.entries(jsonData).forEach(([sectionName, sectionData]) => {
                    sectionData.Questions.forEach((question, index) => {
                        const questionKey = this.getQuestionKey(sectionName, index);
                        this.questions.push({ sectionName, question, index });
                        this.questionLookup.set(questionKey, question);
                        const responseEntry = {
                            sectionName,
                            questionIndex: index,
                            values: new Map()
                        };
                        question.options.forEach((_, optionIndex) => {
                            responseEntry.values.set(optionIndex, "");
                        });
                        this.state.responses.set(questionKey, responseEntry);
                    });
                });
            }

            getQuestionKey(sectionName, questionIndex) {
                return `${sectionName}::${questionIndex}`;
            }

            renderApp() {
                this.shadowRoot.innerHTML = this.getAppTemplate();
                this.bindElements();
                this.addEventListeners();
                this.totalSteps = this.questions.length;
                this.renderCurrentStep();
                this.updateProgressBar();
            }

            getAppTemplate() {
                return `
                    <link rel="stylesheet" href="../styles/styles.css">
                    <div class="app-surface surface-container">
                        <header class="app-header">
                            <div class="app-title-group">
                                <h1 class="headline-large">Arquemétricas</h1>
                                <p class="body-medium">Responde cada sección seleccionando valores únicos para cada esfera.</p>
                            </div>
                            <div class="md3-linear-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${this.questions.length}" aria-valuenow="1">
                                <div class="md3-linear-progress__track">
                                    <div class="md3-linear-progress__indicator" id="progress"></div>
                                </div>
                                <span class="md3-linear-progress__label" id="progress-label"></span>
                            </div>
                        </header>
                        <div id="form-container" class="form-region" aria-live="polite"></div>
                        <div id="form-errors" class="form-errors body-small" role="alert" aria-live="polite"></div>
                        <div class="button-container">
                            <button id="prev-button" class="md3-button md3-button--text hidden">Anterior</button>
                            <div class="button-container__primary">
                                <button id="next-button" class="md3-button md3-button--filled">Siguiente</button>
                                <button id="submit-button" class="md3-button md3-button--filled hidden">Finalizar</button>
                            </div>
                        </div>
                        <div id="results" class="hidden"></div>
                    </div>
                    <dialog id="instructions-dialog" class="md3-dialog" aria-modal="true">
                        <div id="instructions-content" class="md3-dialog__content"></div>
                        <div class="md3-dialog__actions">
                            <button id="close-instructions" class="md3-button md3-button--text">Cerrar</button>
                        </div>
                    </dialog>
                    <button id="show-instructions" class="md3-fab" aria-label="Mostrar instrucciones">
                        <span class="md3-fab__icon">?</span>
                        <span class="md3-fab__label">Instrucciones</span>
                    </button>
                `;
            }

            bindElements() {
                this.formContainer = this.shadowRoot.getElementById('form-container');
                this.prevButton = this.shadowRoot.getElementById('prev-button');
                this.nextButton = this.shadowRoot.getElementById('next-button');
                this.submitButton = this.shadowRoot.getElementById('submit-button');
                this.resultsContainer = this.shadowRoot.getElementById('results');
                this.formErrors = this.shadowRoot.getElementById('form-errors');
                this.instructionsDialog = this.shadowRoot.getElementById('instructions-dialog');
                this.instructionsContent = this.shadowRoot.getElementById('instructions-content');
                this.showInstructionsButton = this.shadowRoot.getElementById('show-instructions');
                this.progressIndicator = this.shadowRoot.getElementById('progress');
                this.progressLabel = this.shadowRoot.getElementById('progress-label');
                this.progressContainer = this.shadowRoot.querySelector('.md3-linear-progress');
            }

            addEventListeners() {
                this.prevButton.addEventListener('click', () => this.navigateStep(-1));
                this.nextButton.addEventListener('click', () => this.navigateStep(1));
                this.submitButton.addEventListener('click', () => this.calculateResults());
                this.showInstructionsButton.addEventListener('click', () => this.showInstructions());
                this.shadowRoot.getElementById('close-instructions').addEventListener('click', () => this.instructionsDialog.close());
            }

            renderCurrentStep() {
                const { sectionName, question, index } = this.questions[this.currentStep];
                const sectionInfo = this.sectionMetadata[sectionName] || {};

                this.formContainer.innerHTML = this.getQuestionTemplate(sectionName, question, index, sectionInfo);
                this.updateButtons();
                this.restoreResponses(sectionName, index);
                this.addSelectListeners(sectionName, index);
                this.validateCurrentStep();

                this.formContainer.classList.remove('fade-in');
                void this.formContainer.offsetWidth; // Trigger reflow
                this.formContainer.classList.add('fade-in');

                this.updateProgressBar();
            }

            getSectionInfo(sectionName) {
                return this.sectionMetadata[sectionName] || {};
            }

            getQuestionTemplate(sectionName, question, index, sectionInfo) {
                const helperText = sectionInfo.Instructions || 'Selecciona un valor diferente para cada esfera listada.';
                return `
                    <article class="question-card surface-container-high" data-section="${sectionName}" data-question="${index}">
                        <header class="question-card__header">
                            <span class="question-chip label-large">${sectionName}</span>
                            <h2 class="headline-small">${question.question}</h2>
                        </header>
                        <div class="question-card__body">
                            ${question.options.map((option, optionIndex) => `
                                <div class="md3-field">
                                    <label class="md3-field__label body-medium" for="${sectionName}-q${index}-o${optionIndex}">${option.text}</label>
                                    <div class="md3-select">
                                        <select id="${sectionName}-q${index}-o${optionIndex}" data-option-index="${optionIndex}" aria-label="${option.text}" aria-describedby="${sectionName}-q${index}-support ${sectionName}-q${index}-error">
                                            <option value="">Selecciona una opción</option>
                                            ${(sectionInfo.Values ? Object.entries(sectionInfo.Values) : []).map(([value, text]) => `
                                                <option value="${value}">${text}</option>
                                            `).join('')}
                                        </select>
                                        <span class="md3-field__indicator"></span>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                        <p id="${sectionName}-q${index}-support" class="md3-supporting-text body-small">${helperText}</p>
                        <p id="${sectionName}-q${index}-error" class="md3-error-text body-small" role="alert"></p>
                    </article>
                `;
            }

            updateProgressBar() {
                if (!this.totalSteps) return;
                const stepNumber = this.currentStep + 1;
                const progress = (stepNumber / this.totalSteps) * 100;
                this.progressIndicator.style.width = `${progress}%`;
                if (this.progressContainer) {
                    this.progressContainer.setAttribute('aria-valuenow', `${stepNumber}`);
                }
                if (this.progressLabel) {
                    this.progressLabel.textContent = `Paso ${stepNumber} de ${this.totalSteps}`;
                }
            }

            addSelectListeners(sectionName, questionIndex) {
                const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${questionIndex}"]`));
                selects.forEach(select => {
                    const optionIndex = Number(select.dataset.optionIndex);
                    select.addEventListener('change', () => {
                        this.handleSelectionChange(sectionName, questionIndex, optionIndex, select);
                    });
                });
            }

            updateDropdowns(sectionName, questionIndex) {
                const questionKey = this.getQuestionKey(sectionName, questionIndex);
                const entry = this.state.responses.get(questionKey);
                const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${questionIndex}"]`));
                const valueCounts = this.getValueCounts(entry);

                selects.forEach(select => {
                    this.updateSelectOptions(select, valueCounts);
                });
            }

            handleSelectionChange(sectionName, questionIndex, optionIndex, select) {
                const value = select.value;
                const questionKey = this.getQuestionKey(sectionName, questionIndex);
                const entry = this.state.responses.get(questionKey);

                const selectContainer = select.closest('.md3-select');

                if (value && this.isValueUsed(entry, value, optionIndex)) {
                    select.value = '';
                    this.updateResponse(sectionName, questionIndex, optionIndex, '');
                    this.setQuestionError(sectionName, questionIndex, 'Ese valor ya se ha utilizado en esta pregunta. Elige un valor diferente.');
                    if (selectContainer) {
                        selectContainer.classList.add('md3-select--error');
                    }
                    select.setAttribute('aria-invalid', 'true');
                } else {
                    this.updateResponse(sectionName, questionIndex, optionIndex, value);
                    this.setQuestionError(sectionName, questionIndex, '');
                    if (selectContainer) {
                        selectContainer.classList.remove('md3-select--error');
                    }
                    select.removeAttribute('aria-invalid');
                }

                this.updateDropdowns(sectionName, questionIndex);
                this.validateCurrentStep();
            }

            updateSelectOptions(select, valueCounts) {
                const options = Array.from(select.options);
                options.forEach(option => {
                    if (option.value === '') {
                        option.disabled = false;
                        return;
                    }
                    const count = valueCounts[option.value] || 0;
                    const isCurrentSelection = select.value === option.value;
                    const countExcludingCurrent = count - (isCurrentSelection ? 1 : 0);
                    option.disabled = countExcludingCurrent > 0;
                });
            }

            updateResponse(sectionName, questionIndex, optionIndex, value) {
                const questionKey = this.getQuestionKey(sectionName, questionIndex);
                const entry = this.state.responses.get(questionKey);
                if (!entry) return;
                entry.values.set(optionIndex, value);
            }

            isValueUsed(entry, value, currentIndex) {
                let isUsed = false;
                entry.values.forEach((storedValue, storedIndex) => {
                    if (storedIndex !== currentIndex && storedValue === value && value !== '') {
                        isUsed = true;
                    }
                });
                return isUsed;
            }

            getValueCounts(entry) {
                const counts = {};
                if (!entry) return counts;
                entry.values.forEach(value => {
                    if (!value) return;
                    counts[value] = (counts[value] || 0) + 1;
                });
                return counts;
            }

            getDuplicateValues(entry) {
                const counts = this.getValueCounts(entry);
                return Object.entries(counts)
                    .filter(([, count]) => count > 1)
                    .map(([value]) => value);
            }

            setQuestionError(sectionName, questionIndex, message) {
                const questionKey = this.getQuestionKey(sectionName, questionIndex);
                if (message) {
                    this.state.errors.set(questionKey, message);
                } else {
                    this.state.errors.delete(questionKey);
                }
                const errorElement = this.shadowRoot.getElementById(`${sectionName}-q${questionIndex}-error`);
                if (errorElement) {
                    errorElement.textContent = message;
                    errorElement.classList.toggle('is-visible', Boolean(message));
                }
            }

            getStoredError(sectionName, questionIndex) {
                const questionKey = this.getQuestionKey(sectionName, questionIndex);
                return this.state.errors.get(questionKey) || '';
            }

            displayFormErrors(messages) {
                if (!this.formErrors) return;
                this.formErrors.replaceChildren();
                if (!messages.length) {
                    this.formErrors.classList.remove('is-visible');
                    return;
                }
                const fragment = document.createDocumentFragment();
                messages.forEach(message => {
                    const line = document.createElement('p');
                    line.textContent = message;
                    fragment.appendChild(line);
                });
                this.formErrors.appendChild(fragment);
                this.formErrors.classList.add('is-visible');
            }

            restoreResponses(sectionName, questionIndex) {
                const questionKey = this.getQuestionKey(sectionName, questionIndex);
                const entry = this.state.responses.get(questionKey);
                if (!entry) return;

                const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${questionIndex}"]`));
                selects.forEach((select, optionIndex) => {
                    const storedValue = entry.values.get(optionIndex) || '';
                    select.value = storedValue;
                });
                this.updateDropdowns(sectionName, questionIndex);

                const storedError = this.getStoredError(sectionName, questionIndex);
                if (storedError) {
                    selects.forEach(select => {
                        const selectContainer = select.closest('.md3-select');
                        if (selectContainer) {
                            selectContainer.classList.add('md3-select--error');
                        }
                        select.setAttribute('aria-invalid', 'true');
                    });
                    this.setQuestionError(sectionName, questionIndex, storedError);
                }
            }

            navigateStep(direction) {
                const nextStep = this.currentStep + direction;
                if (nextStep < 0 || nextStep >= this.questions.length) {
                    return;
                }
                this.currentStep = nextStep;
                this.renderCurrentStep();
            }

            updateButtons() {
                const isFirstStep = this.currentStep === 0;
                const isLastStep = this.currentStep === this.questions.length - 1;

                this.prevButton.classList.toggle('hidden', isFirstStep);
                this.prevButton.disabled = isFirstStep;
                this.prevButton.setAttribute('aria-disabled', isFirstStep ? 'true' : 'false');

                this.nextButton.classList.toggle('hidden', isLastStep);
                this.submitButton.classList.toggle('hidden', !isLastStep);
            }

            showInstructions() {
                const { sectionName } = this.questions[this.currentStep];
                const sectionInfo = this.getSectionInfo(sectionName);

                this.instructionsContent.innerHTML = this.getInstructionsTemplate(sectionName, sectionInfo);
                this.instructionsDialog.showModal();
            }

            getInstructionsTemplate(sectionName, sectionInfo) {
                const valuesList = sectionInfo.Values ? Object.entries(sectionInfo.Values) : [];
                const spheresList = sectionInfo.Spheres ? Object.entries(sectionInfo.Spheres) : [];
                return `
                    <h2 class="headline-small">${sectionName}</h2>
                    <p class="body-medium">${sectionInfo.Instructions || ''}</p>
                    <h3>Values:</h3>
                    <ul>
                        ${valuesList.map(([value, text]) => `<li>${value}: ${text}</li>`).join('')}
                    </ul>
                    <h3>Spheres:</h3>
                    <ul>
                        ${spheresList.map(([sphere, description]) => `<li>${sphere}: ${description}</li>`).join('')}
                    </ul>
                `;
            }

            validateSelections() {
                let isValid = true;
                const errorMessages = [];
                let firstInvalidKey = null;

                this.state.responses.forEach(entry => {
                    const questionKey = this.getQuestionKey(entry.sectionName, entry.questionIndex);
                    const question = this.questionLookup.get(questionKey);
                    if (!question) {
                        return;
                    }

                    const values = Array.from(entry.values.values());
                    const filledValues = values.filter(value => value !== '');
                    const duplicates = this.getDuplicateValues(entry);

                    if (filledValues.length < question.options.length) {
                        isValid = false;
                        errorMessages.push(`Completa todas las opciones en "${question.question}".`);
                        if (!firstInvalidKey) {
                            firstInvalidKey = { sectionName: entry.sectionName, questionIndex: entry.questionIndex };
                        }
                    }

                    if (duplicates.length) {
                        isValid = false;
                        const duplicateMessage = `No puedes repetir los valores ${duplicates.join(', ')} en "${question.question}".`;
                        errorMessages.push(duplicateMessage);
                        this.setQuestionError(entry.sectionName, entry.questionIndex, duplicateMessage);
                        if (!firstInvalidKey) {
                            firstInvalidKey = { sectionName: entry.sectionName, questionIndex: entry.questionIndex };
                        }
                    }
                });

                return { isValid, errorMessages, firstInvalidKey };
            }

            calculateResults() {
                const { isValid, errorMessages, firstInvalidKey } = this.validateSelections();

                if (!isValid) {
                    this.displayFormErrors(errorMessages);
                    if (firstInvalidKey) {
                        const targetStep = this.questions.findIndex(question => question.sectionName === firstInvalidKey.sectionName && question.index === firstInvalidKey.questionIndex);
                        if (targetStep !== -1 && targetStep !== this.currentStep) {
                            this.currentStep = targetStep;
                            this.renderCurrentStep();
                        }
                    }
                    return;
                }

                this.displayFormErrors([]);

                const results = this.initializeResults();
                this.processResponses(results);

                // Calculate Attraction Order
                const attractionOrder = this.calculateAttractionOrder(results);

                // Calculate Temperaments
                const temperaments = this.calculateTemperaments(attractionOrder);

                // Calculate Dominant and Recessive Archetypes using the new function
                const { dominantArchetypes, recessiveArchetypes } = this.calculateArchetypes(attractionOrder);

                const archetypeRole = this.determineArchetypeRole(attractionOrder); 
                
                // Calculate Duo Recommendation
                const duoRecommendation = this.calculateDuoRecommendation(archetypeRole);

                this.displayResults(archetypeRole, attractionOrder, results, temperaments, dominantArchetypes, recessiveArchetypes, duoRecommendation);
                this.showCongratulations();
            }

            calculateTemperaments(attractionOrder) {
                const temperaments = {
                    fixed: [],
                    mixed: null
                };

                const sphereScores = {};
                attractionOrder.forEach(item => {
                    sphereScores[item.sphere] = item.level;
                });

                // Helper functions
                const isDominantOrSubdominantOrSubrecessive = (sphere) => sphereScores[sphere] >= 40; // Adjusted to include all levels
                const isDominant = (sphere) => sphereScores[sphere] === 80;
                const isRecessive = (sphere) => sphereScores[sphere] === 20;

                // Fixed temperaments
                if (isDominant('Sexocreativa') && isDominantOrSubdominantOrSubrecessive('Corpomaterial')) {
                    temperaments.fixed.push("Extrovertido");
                }
                if (isDominant('Corpomaterial') && isDominantOrSubdominantOrSubrecessive('Sexocreativa')) {
                    temperaments.fixed.push("Extrovertido");
                }
                if (isDominant('Emocional') && isDominantOrSubdominantOrSubrecessive('Intelectual')) {
                    temperaments.fixed.push("Introvertido");
                }
                if (isDominant('Intelectual') && isDominantOrSubdominantOrSubrecessive('Emocional')) {
                    temperaments.fixed.push("Introvertido");
                }
                if (isDominant('Sexocreativa') && isDominantOrSubdominantOrSubrecessive('Intelectual')) {
                    temperaments.fixed.push("Activo");
                }
                if (isDominant('Intelectual') && isDominantOrSubdominantOrSubrecessive('Sexocreativa')) {
                    temperaments.fixed.push("Activo");
                }
                if (isDominant('Emocional') && isDominantOrSubdominantOrSubrecessive('Corpomaterial')) {
                    temperaments.fixed.push("Pasivo");
                }
                if (isDominant('Corpomaterial') && isDominantOrSubdominantOrSubrecessive('Emocional')) {
                    temperaments.fixed.push("Pasivo");
                }
                if (isDominant('Sexocreativa') && isDominantOrSubdominantOrSubrecessive('Emocional')) {
                    temperaments.fixed.push("Instintivo");
                }
                if (isDominant('Emocional') && isDominantOrSubdominantOrSubrecessive('Sexocreativa')) {
                    temperaments.fixed.push("Instintivo");
                }
                if (isDominant('Corpomaterial') && isDominantOrSubdominantOrSubrecessive('Intelectual')) {
                    temperaments.fixed.push("Metódico");
                }
                if (isDominant('Intelectual') && isDominantOrSubdominantOrSubrecessive('Corpomaterial')) {
                    temperaments.fixed.push("Metódico");
                }

                // Mixed temperaments
                if ((isDominant('Emocional') && isRecessive('Intelectual')) || (isDominant('Intelectual') && isRecessive('Emocional'))) {
                    temperaments.mixed = "Ambivertido Introvertido";
                } else if ((isDominant('Sexocreativa') && isRecessive('Corpomaterial')) || (isDominant('Corpomaterial') && isRecessive('Sexocreativa'))) {
                    temperaments.mixed = "Ambivertido Extrovertido";
                } else if ((isDominant('Emocional') && isRecessive('Corpomaterial')) || (isDominant('Corpomaterial') && isRecessive('Emocional'))) {
                    temperaments.mixed = "Híbrido Pasivo";
                } else if ((isDominant('Sexocreativa') && isRecessive('Intelectual')) || (isDominant('Intelectual') && isRecessive('Sexocreativa'))) {
                    temperaments.mixed = "Híbrido Activo";
                } else if ((isDominant('Sexocreativa') && isRecessive('Emocional')) || (isDominant('Emocional') && isRecessive('Sexocreativa'))) {
                    temperaments.mixed = "Quimérico Instintivo";
                } else if ((isDominant('Corpomaterial') && isRecessive('Intelectual')) || (isDominant('Intelectual') && isRecessive('Corpomaterial'))) {
                    temperaments.mixed = "Quimérico Metódico";
                }

                // Ensure we have exactly two fixed temperaments
                if (temperaments.fixed.length > 2) {
                    temperaments.fixed = temperaments.fixed.slice(0, 2);
                } else if (temperaments.fixed.length < 2) {
                    console.warn("Warning: Less than two fixed temperaments found.");
                }

                return temperaments;
            }

            calculateSphereScore(sphereValues) {
                return sphereValues[80] * 4 + sphereValues[60] * 3 + sphereValues[40] * 2 + sphereValues[20];
            }

            calculateArchetypes(attractionOrder) {
                const archetypeMap = {
                    Intelectual: { dominant: "Sabio", recessive: "Genio" },
                    Corpomaterial: { dominant: "Guerrero", recessive: "Campeón" },
                    Emocional: { dominant: "Santo", recessive: "Amante" },
                    Sexocreativa: { dominant: "Leyenda", recessive: "Héroe" }
                };

                const dominantArchetypes = [];
                const recessiveArchetypes = [];

                attractionOrder.forEach(({ sphere, level }) => {
                    if (level === 80 || level === 60) {
                        dominantArchetypes.push(archetypeMap[sphere].dominant);
                    } else if (level === 40 || level === 20) {
                        recessiveArchetypes.push(archetypeMap[sphere].recessive);
                    }
                });

                return { dominantArchetypes, recessiveArchetypes };
            }

            calculateDuoRecommendation(archetypeRole) {
                const duoRecommendations = {
                    Shaper: "Harmonist",
                    Harmonist: "Shaper",
                    Strategist: "Worker",
                    Worker: "Strategist",
                    Sabio: "Campeón", // Example additions based on your archetype mapping
                    Genio: "Guerrero",
                    Santo: "Amante",
                    Leyenda: "Héroe",
                    Héroe: "Leyenda",
                    Amante: "Santo",
                    Campeón: "Sabio",
                    Guerrero: "Genio"
                };
                return duoRecommendations[archetypeRole] || "N/A";
            }

            initializeResults() {
                return {
                    Corpomaterial: { 20: 0, 40: 0, 60: 0, 80: 0 },
                    Intelectual: { 20: 0, 40: 0, 60: 0, 80: 0 },
                    Emocional: { 20: 0, 40: 0, 60: 0, 80: 0 },
                    Sexocreativa: { 20: 0, 40: 0, 60: 0, 80: 0 }
                };
            }

            processResponses(results) {
                this.state.responses.forEach(entry => {
                    const questionKey = this.getQuestionKey(entry.sectionName, entry.questionIndex);
                    const question = this.questionLookup.get(questionKey);
                    if (!question) return;

                    entry.values.forEach((value, optionIndex) => {
                        if (!value) return;
                        const sphere = question.options[optionIndex].sphere;
                        results[sphere][parseInt(value, 10)]++;
                    });
                });
            }

            determineArchetypeRole(attractionOrder) {
                const archetypeRoles = {
                    Corpomaterial: "Strategist",
                    Intelectual: "Worker",
                    Emocional: "Shaper",
                    Sexocreativa: "Harmonist"
                };

                // Get the chosen recessive sphere from the results
                const recessiveSphere = attractionOrder.find(item => item.level === 20)?.sphere;
                return recessiveSphere ? archetypeRoles[recessiveSphere] : ""; // Return the role based on the recessive sphere
            }

            calculateAttractionOrder(results) {              
                const spheres = Object.keys(results);
                const levels = [80, 60, 40, 20];
                const assignedLevels = new Set();
                const attractionOrder = [];

                // Helper function to get the highest vote count and its corresponding level for a sphere
                function getHighestVoteInfo(sphere) {
                    let highestVotes = 0;
                    let highestLevel = 0;
                    let totalVotes = 0;
                    for (const level of levels) {
                        const votes = results[sphere][level];
                        totalVotes += votes;
                        if (votes > highestVotes) {
                            highestVotes = votes;
                            highestLevel = level;
                        }
                    }
                    return { sphere, highestVotes, highestLevel, totalVotes };
                }

                // Sort spheres based on their highest vote count, using total votes as a tiebreaker
                const sortedSpheres = spheres
                    .map(getHighestVoteInfo)
                    .sort((a, b) => b.highestVotes - a.highestVotes || b.totalVotes - a.totalVotes);

                // Assign levels to spheres
                for (const sphereInfo of sortedSpheres) {
                    let assignedLevel = sphereInfo.highestLevel;
                    
                    // If the highest level is already assigned, find the next highest available level
                    if (assignedLevels.has(assignedLevel)) {
                        assignedLevel = levels.find(level => !assignedLevels.has(level) && results[sphereInfo.sphere][level] > 0);
                    }
                    
                    // If no level with votes is available, assign the highest available level
                    if (!assignedLevel) {
                        assignedLevel = levels.find(level => !assignedLevels.has(level));
                    }

                    attractionOrder.push({
                        sphere: sphereInfo.sphere,
                        level: assignedLevel,
                        votes: results[sphereInfo.sphere][assignedLevel]
                    });
                    assignedLevels.add(assignedLevel);
                }

                // Sort the final order by level
                attractionOrder.sort((a, b) => b.level - a.level);

                return attractionOrder;
            }

            displayResults(archetypeRole, attractionOrder, results, temperaments, dominantArchetypes, recessiveArchetypes, duoRecommendation) {
                const [dominant, subDominant, subRecessive, recessive] = attractionOrder.map(({ sphere }) => sphere);
                let formattedTemperaments;
                let temperamentsArray;

                if (Array.isArray(temperaments)) {
                    formattedTemperaments = temperaments.join(", ");
                    temperamentsArray = temperaments;
                } else {
                    formattedTemperaments = [...temperaments.fixed, temperaments.mixed].filter(Boolean).join(", ");
                    temperamentsArray = [...temperaments.fixed, temperaments.mixed].filter(Boolean);
                }
                let resultHTML = `<h2>Resultados</h2>
                    <p>Tu rol arquetípico es: ${archetypeRole}</p>
                    <p>Tus temperamentos son: ${formattedTemperaments}</p>
                    <p>Tus arquetipos dominantes son: ${dominantArchetypes.join(", ")}</p>
                    <p>Tus arquetipos recesivos son: ${recessiveArchetypes.join(", ")}</p>
                    <p>La atracción de tus esferas:</p>
                    <ul>
                        <li>Tu esfera dominante es (esfera con más 80s): ${dominant}</li>
                        <li>Tu sub-dominante (más 60s): ${subDominant}</li>
                        <li>Tu sub-recesiva (más 40s): ${subRecessive}</li>
                        <li>Tu recesiva (más 20s): ${recessive}</li>
                    </ul>
                    <p>Recomendación dúo: ${duoRecommendation}</p>
                    <p>Resultados para cada una de tus esferas:</p>`;

                Object.entries(results).forEach(([sphere, values]) => {
                    resultHTML += `<p>${sphere}: `;
                    Object.entries(values).forEach(([value, count]) => {
                        resultHTML += `${value}: ${count}, `;
                    });
                    resultHTML = resultHTML.slice(0, -2) + '</p>';
                });

                // Detailed Results Section
                resultHTML += `<h3>Resultados: Explicaciones</h3>`;

                // Role Explanation
                resultHTML += `<p>${this.archetypeTextData["archetyperole_explanation"]}</p>`; // Role Explanation
                resultHTML += `<ul><li>${this.archetypeTextData[`${archetypeRole.toLowerCase()}_result`]}</li></ul>`; // Specific Role Result

                // Temperaments
                resultHTML += `<p>${this.pdfTextData["temperament_explanation"]}</p>`;
                temperamentsArray.forEach(temperament => {
                    const key = temperament.toLowerCase().replace(/ /g, '_');
                    resultHTML += `<ul><li>${this.pdfTextData[`${key}_result`]}</li></ul>`; // Specific Temperament Result
                });

                // Dominant Archetypes
                resultHTML += `<p>${this.dominantRecessiveTextData["archetype_explanation"]}</p>`;
                dominantArchetypes.forEach(archetype => {
                    const key = archetype.toLowerCase();
                    resultHTML += `<ul><li>${this.dominantRecessiveTextData[`${key}_result`]}</li></ul>`; // Dominant Archetype Result
                });

                // Recessive Archetypes
                recessiveArchetypes.forEach(archetype => {
                    const key = archetype.toLowerCase();
                    resultHTML += `<ul><li>${this.dominantRecessiveTextData[`${key}_result`]}</li></ul>`; // Recessive Archetype Result
                });

                // Attraction
                resultHTML += `<p>${this.attractionTextData["attraction_explanation"]}</p>`;
                const dominantSpheres = attractionOrder.slice(0, 2).map(item => item.sphere).join(', ');
                const recessiveSpheres = attractionOrder.slice(2, 4).map(item => item.sphere).join(', ');
                resultHTML += `<ul><li>${this.attractionTextData["dominant_sphere_result"].replace('{lista de esferas dominantes}', dominantSpheres)}</li></ul>`;
                resultHTML += `<ul><li>${this.attractionTextData["recessive_sphere_result"].replace('{lista de esferas recesivas}', recessiveSpheres)}</li></ul>`;

                // Solo/Duo
                resultHTML += `<p>${this.soloDuoTextData["solo_duo_explanation"]}</p>`;
                resultHTML += `<ul><li>${this.soloDuoTextData["solo_dimension_result"]}</li></ul>`;
                resultHTML += `<ul><li>${this.soloDuoTextData["duo_dimension_result"]}</li></ul>`;
                resultHTML += `<ul><li>${this.soloDuoTextData["duo_recommendation"]
                    .replace('{rol arquetípico}', archetypeRole)
                    .replace('{rol complementario}', duoRecommendation)}</li></ul>`;

                resultHTML += `
                    <button id="download-pdf" class="md3-button md3-button--filled">Descargar PDF</button>
                    <button id="download-csv" class="md3-button md3-button--filled-tonal">Descargar CSV</button>
                `;
                this.resultsContainer.innerHTML = resultHTML;
                this.resultsContainer.classList.remove('hidden');

                this.addDownloadListeners(results); // Pass results to download listeners
            }

            addDownloadListeners(results) {
                this.shadowRoot.getElementById('download-pdf').addEventListener('click', () => this.downloadPdf(results)); // Pass results to downloadPdf
                this.shadowRoot.getElementById('download-csv').addEventListener('click', () => this.downloadCsv());
            }

            downloadCsv() {
                const csvContent = this.generateCsvContent();
                const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                this.downloadFile(blob, 'arquemetricas_responses.csv');
            }

            generateCsvContent() {
                let csvContent = 'Section,Question,Option,Response\n';
                this.state.responses.forEach(entry => {
                    const questionKey = this.getQuestionKey(entry.sectionName, entry.questionIndex);
                    const question = this.questionLookup.get(questionKey);
                    if (!question) return;
                    entry.values.forEach((response, optionIndex) => {
                        const option = question.options[optionIndex];
                        csvContent += `"${entry.sectionName}","${question.question}","${option.text}","${response}"\n`;
                    });
                });
                return csvContent;
            }

            downloadPdf(results) {
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF();
                
                doc.setFontSize(18);
                doc.text('Arquemetricas Results', 20, 20);
                
                doc.setFontSize(12);
                let yPos = 40;
                
                const attractionOrder = this.calculateAttractionOrder(results);
                const archetypeRole = this.determineArchetypeRole(attractionOrder); 
                const { dominantArchetypes, recessiveArchetypes } = this.calculateArchetypes(attractionOrder);
                const temperaments = this.calculateTemperaments(attractionOrder);
                const duoRecommendation = this.calculateDuoRecommendation(archetypeRole);

                // Define temperamentsArray inside downloadPdf
                const temperamentsArray = [...temperaments.fixed, temperaments.mixed].filter(Boolean);

                // Basic Results
                doc.text(`Archetype Role: ${archetypeRole}`, 20, yPos);
                yPos += 10;
                
                doc.text('Attraction Order:', 20, yPos);
                yPos += 10;
                attractionOrder.forEach(({ sphere }, index) => {
                    doc.text(`${index + 1}. ${sphere}`, 30, yPos);
                    yPos += 10;
                });
                
                yPos += 10;
                doc.text('Sphere Results:', 20, yPos);
                yPos += 10;
                
                Object.entries(results).forEach(([sphere, values]) => {
                    const resultText = `${sphere}: ${Object.entries(values).map(([value, count]) => `${value}: ${count}`).join(', ')}`;
                    doc.text(resultText, 30, yPos);
                    yPos += 10;
                });

                // Detailed Results Section
                yPos += 10;
                doc.setFontSize(14);
                doc.text('Detailed Results and Explanations', 20, yPos);
                yPos += 10;
                doc.setFontSize(12);

                // Function to check and add a new page if needed
                const checkPageOverflow = () => {
                    if (yPos > doc.internal.pageSize.height - 20) { // 20 is a margin
                        doc.addPage();
                        yPos = 20; // Reset yPos for new page
                    }
                };

                // Archetype Role
                checkPageOverflow();
                doc.text(`Your archetype role is: ${archetypeRole}`, 20, yPos);
                yPos += 10;
                checkPageOverflow();
                this.addWrappedText(doc, this.archetypeTextData["archetyperole_explanation"], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.archetypeTextData["archetyperole_explanation"], 170) + 5;
                checkPageOverflow();
                this.addWrappedText(doc, this.archetypeTextData[`${archetypeRole.toLowerCase()}_result`], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.archetypeTextData[`${archetypeRole.toLowerCase()}_result`], 170) + 10;

                // Temperaments
                doc.text(`Your temperaments are: ${temperaments.fixed.join(', ')}${temperaments.mixed ? `, ${temperaments.mixed}` : ''}`, 20, yPos);
                yPos += 10;
                checkPageOverflow();
                this.addWrappedText(doc, this.pdfTextData["temperament_explanation"], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.pdfTextData["temperament_explanation"], 170) + 5;
                temperamentsArray.forEach(temperament => {
                    if (!temperament) return;
                    const key = temperament.toLowerCase().replace(/ /g, '_');
                    checkPageOverflow();
                    this.addWrappedText(doc, this.pdfTextData[`${key}_result`], 20, yPos, 170);
                    yPos += this.getTextHeight(doc, this.pdfTextData[`${key}_result`], 170) + 5;
                });

                // Archetypes
                doc.text(`Your dominant archetypes are: ${dominantArchetypes.join(', ')}`, 20, yPos);
                yPos += 10;
                checkPageOverflow();
                doc.text(`Your recessive archetypes are: ${recessiveArchetypes.join(', ')}`, 20, yPos);
                yPos += 10;
                checkPageOverflow();
                this.addWrappedText(doc, this.dominantRecessiveTextData["archetype_explanation"], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.dominantRecessiveTextData["archetype_explanation"], 170) + 5;
                dominantArchetypes.forEach(archetype => {
                    const key = archetype.toLowerCase();
                    checkPageOverflow();
                    this.addWrappedText(doc, this.dominantRecessiveTextData[`${key}_result`], 20, yPos, 170);
                    yPos += this.getTextHeight(doc, this.dominantRecessiveTextData[`${key}_result`], 170) + 5;
                });
                recessiveArchetypes.forEach(archetype => {
                    const key = archetype.toLowerCase();
                    checkPageOverflow();
                    this.addWrappedText(doc, this.dominantRecessiveTextData[`${key}_result`], 20, yPos, 170);
                    yPos += this.getTextHeight(doc, this.dominantRecessiveTextData[`${key}_result`], 170) + 5;
                });

                // Attraction
                checkPageOverflow();
                this.addWrappedText(doc, this.attractionTextData["attraction_explanation"], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.attractionTextData["attraction_explanation"], 170) + 5;
                const dominantSpheres = attractionOrder.slice(0, 2).map(item => item.sphere).join(', ');
                const recessiveSpheres = attractionOrder.slice(2, 4).map(item => item.sphere).join(', ');
                this.addWrappedText(doc, this.attractionTextData["dominant_sphere_result"].replace('{lista de esferas dominantes}', dominantSpheres), 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.attractionTextData["dominant_sphere_result"], 170) + 5;
                this.addWrappedText(doc, this.attractionTextData["recessive_sphere_result"].replace('{lista de esferas recesivas}', recessiveSpheres), 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.attractionTextData["recessive_sphere_result"], 170) + 5;

                // Solo/Duo
                checkPageOverflow();
                this.addWrappedText(doc, this.soloDuoTextData["solo_duo_explanation"], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.soloDuoTextData["solo_duo_explanation"], 170) + 5;
                this.addWrappedText(doc, this.soloDuoTextData["solo_dimension_result"], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.soloDuoTextData["solo_dimension_result"], 170) + 5;
                this.addWrappedText(doc, this.soloDuoTextData["duo_dimension_result"], 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.soloDuoTextData["duo_dimension_result"], 170) + 5;
                this.addWrappedText(doc, this.soloDuoTextData["duo_recommendation"]
                    .replace('{rol arquetípico}', archetypeRole)
                    .replace('{rol complementario}', duoRecommendation), 20, yPos, 170);
                yPos += this.getTextHeight(doc, this.soloDuoTextData["duo_recommendation"], 170) + 5;

                doc.save('arquemetricas_results.pdf');
            }

            // Helper function to add wrapped text
            addWrappedText(doc, text, x, y, maxWidth) {
                const lines = doc.splitTextToSize(text, maxWidth);
                doc.text(lines, x, y);
            }

            // Helper function to get text height
            getTextHeight(doc, text, maxWidth) {
                const lines = doc.splitTextToSize(text, maxWidth);
                return lines.length * 5; // Assuming 5 units per line
            }

            downloadFile(blob, filename) {
                const link = document.createElement('a');
                if (link.download !== undefined) {
                    const url = URL.createObjectURL(blob);
                    link.setAttribute('href', url);
                    link.setAttribute('download', filename);
                    link.style.visibility = 'hidden';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                }
            }

            validateCurrentStep() {
                const { sectionName, index } = this.questions[this.currentStep];
                const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${index}"]`));
                const hasBlanks = selects.some(select => select.value === '');
                const storedError = this.getStoredError(sectionName, index);
                const guidanceMessage = !storedError && hasBlanks ? 'Completa todas las opciones para continuar.' : '';
                const errorElement = this.shadowRoot.getElementById(`${sectionName}-q${index}-error`);
                if (errorElement) {
                    const messageToDisplay = storedError || guidanceMessage;
                    errorElement.textContent = messageToDisplay;
                    errorElement.classList.toggle('is-visible', Boolean(messageToDisplay));
                }

                selects.forEach(select => {
                    const isEmpty = select.value === '';
                    const selectContainer = select.closest('.md3-select');
                    if (selectContainer) {
                        selectContainer.classList.toggle('md3-select--incomplete', isEmpty);
                        if (!storedError) {
                            selectContainer.classList.remove('md3-select--error');
                        }
                    }
                    if (isEmpty || storedError) {
                        select.setAttribute('aria-invalid', 'true');
                    } else if (!storedError) {
                        select.removeAttribute('aria-invalid');
                    }
                });

                const isValid = !hasBlanks && !storedError;
                this.nextButton.disabled = !isValid;
                this.nextButton.setAttribute('aria-disabled', this.nextButton.disabled ? 'true' : 'false');
                this.submitButton.disabled = !isValid;
                this.submitButton.setAttribute('aria-disabled', this.submitButton.disabled ? 'true' : 'false');

                return isValid;
            }

            showCongratulations() {
                const congratsDialog = document.createElement('dialog');
                congratsDialog.innerHTML = `
                    <h2>¡Felicidades!</h2>
                    <p>Has completado Arquemetricas y aumentado tu autoconocimiento. Este es un paso importante en tu alineamiento de agentes.</p>
                    <button>Cerrar</button>
                `;
                this.shadowRoot.appendChild(congratsDialog);
                congratsDialog.showModal();
                congratsDialog.querySelector('button').addEventListener('click', () => congratsDialog.close());
            }
        }
        customElements.define('archemetrics-app', ArchemetricsApp);

        // Initialize the app
        document.getElementById('app').appendChild(document.createElement('archemetrics-app'));
    })
    .catch(error => console.error('Error loading JSON files:', error));
});
