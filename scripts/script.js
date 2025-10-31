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
                this.responses = {};
                this.pdfTextData = pdfTextData;
                this.archetypeTextData = archetypeTextData;
                this.dominantRecessiveTextData = dominantRecessiveTextData;
                this.attractionTextData = attractionTextData;
                this.soloDuoTextData = soloDuoTextData;
                this.generateQuestions(jsonData);
                this.renderApp();
            }

            generateQuestions(jsonData) {
                Object.entries(jsonData).forEach(([sectionName, sectionData]) => {
                    sectionData.Questions.forEach((question, index) => {
                        this.questions.push({ sectionName, question, index });
                    });
                });
            }

            renderApp() {
                this.shadowRoot.innerHTML = this.getAppTemplate();
                this.bindElements();
                this.addEventListeners();
                this.renderCurrentStep();
                this.updateProgressBar();
            }

            getAppTemplate() {
                return `
                    <link rel="stylesheet" href="../styles/styles.css">
                    <div class="container">                    
                        <div id="form-container"></div>
                        <div class="progress-bar">
                            <div class="progress" id="progress"></div>
                        </div>
                        <div class="button-container">
                            <button id="prev-button" class="hidden">Previous</button>
                            <button id="next-button">Next</button>
                            <button id="submit-button" class="hidden">Submit</button>
                        </div>
                        <div id="results" class="hidden"></div>
                    </div>
                    <dialog id="instructions-dialog">
                        <div id="instructions-content"></div>
                        <button id="close-instructions">Close</button>
                    </dialog>
                    <button id="show-instructions">Show Instructions</button>
                `;
            }

            bindElements() {
                this.formContainer = this.shadowRoot.getElementById('form-container');
                this.prevButton = this.shadowRoot.getElementById('prev-button');
                this.nextButton = this.shadowRoot.getElementById('next-button');
                this.submitButton = this.shadowRoot.getElementById('submit-button');
                this.resultsContainer = this.shadowRoot.getElementById('results');
                this.instructionsDialog = this.shadowRoot.getElementById('instructions-dialog');
                this.instructionsContent = this.shadowRoot.getElementById('instructions-content');
                this.showInstructionsButton = this.shadowRoot.getElementById('show-instructions');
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
                const sectionInfo = this.getSectionInfo(sectionName, jsonData);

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

            getSectionInfo(sectionName, jsonData) {
                return jsonData[sectionName]["Discomfort and Archetypical Roles"] || jsonData[sectionName]["Comfort and Archetypical Roles"];
            }

            getQuestionTemplate(sectionName, question, index, sectionInfo) {
                return `
                    <div class="question">
                        <h2>${sectionName}</h2>
                        <h3>${question.question}</h3>
                        ${question.options.map((option, optionIndex) => `
                            <div>
                                <label for="${sectionName}-q${index}-o${optionIndex}">${option.text}:</label>
                                <select id="${sectionName}-q${index}-o${optionIndex}" aria-label="${option.text}">
                                    <option value="">Select an option</option>
                                    ${Object.entries(sectionInfo.Values).map(([value, text]) => `
                                        <option value="${value}">${text}</option>
                                    `).join('')}
                                </select>
                            </div>
                        `).join('')}
                    </div>
                `;
            }

            updateProgressBar() {
                const progress = ((this.currentStep + 1) / this.questions.length) * 100;
                this.shadowRoot.getElementById('progress').style.width = `${progress}%`;
            }

            addSelectListeners(sectionName, questionIndex) {
                const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${questionIndex}"]`));
                selects.forEach(select => {
                    select.addEventListener('change', () => {
                        this.updateDropdowns(sectionName, questionIndex);
                        this.validateCurrentStep(); 
                    });
                });
            }

            provideFeedback(select) {
                const sphere = select.dataset.sphere;
                const value = select.value;
                const feedbackElement = document.createElement('div');
                feedbackElement.textContent = `You selected ${value} for ${sphere}`;
                feedbackElement.style.marginTop = '0.5rem';
                feedbackElement.style.fontStyle = 'italic';
                
                const existingFeedback = select.parentNode.querySelector('.feedback');
                if (existingFeedback) {
                    existingFeedback.remove();
                }
                
                feedbackElement.classList.add('feedback', 'fade-in');
                select.parentNode.appendChild(feedbackElement);
            }

            updateDropdowns(sectionName, questionIndex) {
                const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${questionIndex}"]`));
                const selectedValues = selects.map(select => select.value).filter(value => value !== "");

                selects.forEach(select => {
                    this.updateSelectOptions(select, selectedValues);
                    this.checkForDuplicateValues(select, selectedValues);
                });

                this.saveResponses(sectionName, questionIndex);
            }

            updateSelectOptions(select, selectedValues) {
                const options = Array.from(select.options);
                options.forEach(option => {
                    if (option.value === "") return;
                    const isSelected = selectedValues.includes(option.value);
                    const isCurrentSelection = select.value === option.value;
                    option.disabled = isSelected && !isCurrentSelection;
                });
                select.style.backgroundColor = '';
            }

            checkForDuplicateValues(select, selectedValues) {
                if (selectedValues.filter(value => value === select.value).length > 1) {
                    select.style.backgroundColor = 'yellow';
                    alert('Has seleccionado un valor duplicado. Por favor, elige un valor diferente.');
                    select.value = '';
                }
            }

            saveResponses(sectionName, questionIndex) {
                if (!this.responses[sectionName]) {
                    this.responses[sectionName] = {};
                }
                if (!this.responses[sectionName][questionIndex]) {
                    this.responses[sectionName][questionIndex] = {};
                }
                const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${questionIndex}"]`));
                selects.forEach((select, optionIndex) => {
                    this.responses[sectionName][questionIndex][optionIndex] = select.value;
                });
            }

            restoreResponses(sectionName, questionIndex) {
                if (this.responses[sectionName] && this.responses[sectionName][questionIndex]) {
                    const selects = Array.from(this.shadowRoot.querySelectorAll(`select[id^="${sectionName}-q${questionIndex}"]`));
                    selects.forEach((select, optionIndex) => {
                        select.value = this.responses[sectionName][questionIndex][optionIndex] || "";
                    });
                    this.updateDropdowns(sectionName, questionIndex);
                }
            }

            navigateStep(direction) {
                this.currentStep += direction;
                this.renderCurrentStep();
            }

            updateButtons() {
                this.prevButton.classList.toggle('hidden', this.currentStep === 0);
                this.nextButton.classList.toggle('hidden', this.currentStep === this.questions.length - 1);
                this.submitButton.classList.toggle('hidden', this.currentStep !== this.questions.length - 1);
            }

            showInstructions() {
                const { sectionName } = this.questions[this.currentStep];
                const sectionInfo = this.getSectionInfo(sectionName, jsonData);
                
                this.instructionsContent.innerHTML = this.getInstructionsTemplate(sectionName, sectionInfo);
                this.instructionsDialog.showModal();
            }

            getInstructionsTemplate(sectionName, sectionInfo) {
                return `
                    <h2>${sectionName} Instructions</h2>
                    <p>${sectionInfo.Instructions}</p>
                    <h3>Values:</h3>
                    <ul>
                        ${Object.entries(sectionInfo.Values).map(([value, text]) => `<li>${value}: ${text}</li>`).join('')}
                    </ul>
                    <h3>Spheres:</h3>
                    <ul>
                        ${Object.entries(sectionInfo.Spheres).map(([sphere, description]) => `<li>${sphere}: ${description}</li>`).join('')}
                    </ul>
                `;
            }

            validateSelections() {
                let isValid = true;
                const errorMessages = [];

                Object.entries(this.responses).forEach(([sectionName, sectionResponses]) => {
                    Object.entries(sectionResponses).forEach(([questionIndex, questionResponses]) => {
                        const selectedValues = Object.values(questionResponses).filter(value => value !== "");
                        if (new Set(selectedValues).size !== selectedValues.length) {
                            isValid = false;
                            const questionText = this.questions.find(q => q.sectionName === sectionName && q.index.toString() === questionIndex).question.question;
                            errorMessages.push(`Hay valores duplicados en la pregunta: "${questionText}"`);
                        }
                    });
                });

                return { isValid, errorMessages };
            }

            calculateResults() {
                const { isValid, errorMessages } = this.validateSelections();
                
                if (!isValid) {
                    alert('Has elegido valores iguales dentro de una misma pregunta. Por favor, corrígelos antes de enviar:\n\n' + errorMessages.join('\n'));
                    return;
                }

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
                Object.entries(this.responses).forEach(([sectionName, sectionResponses]) => {
                    Object.entries(sectionResponses).forEach(([questionIndex, questionResponses]) => {
                        const question = this.questions.find(q => q.sectionName === sectionName && q.index.toString() === questionIndex).question;
                        Object.entries(questionResponses).forEach(([optionIndex, value]) => {
                            if (value) {
                                const sphere = question.options[optionIndex].sphere;
                                results[sphere][parseInt(value)]++;
                            }
                        });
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
                    <button id="download-pdf">Download PDF</button>
                    <button id="download-csv">Download CSV</button>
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
                Object.entries(this.responses).forEach(([sectionName, sectionResponses]) => {
                    Object.entries(sectionResponses).forEach(([questionIndex, questionResponses]) => {
                        const question = this.questions.find(q => q.sectionName === sectionName && q.index.toString() === questionIndex).question;
                        Object.entries(questionResponses).forEach(([optionIndex, response]) => {
                            const option = question.options[optionIndex];
                            csvContent += `"${sectionName}","${question.question}","${option.text}","${response}"\n`;
                        });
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
                const isValid = selects.every(select => select.value !== "");
                
                selects.forEach(select => {
                    select.style.border = select.value === "" ? "2px solid red" : "";
                });

                this.nextButton.disabled = !isValid;
                this.submitButton.disabled = !isValid;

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
