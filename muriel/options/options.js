// Muriel Options Page
document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  setupEventListeners();
});

async function loadSettings() {
  const settings = await sendMessage({ type: 'GET_SETTINGS' });
  
  document.getElementById('geminiKey').value = settings.geminiApiKey || '';
  document.getElementById('elevenLabsKey').value = settings.elevenLabsApiKey || '';
  document.getElementById('preferElevenLabs').checked = settings.preferElevenLabs;
  document.getElementById('ghostEnabled').checked = settings.ghostEnabled;
  document.getElementById('enableVoice').checked = settings.enableVoice;
  document.getElementById('enableNotifications').checked = settings.enableNotifications;
  document.getElementById('enablePageModifications').checked = settings.enablePageModifications;
  document.getElementById('trackingEnabled').checked = settings.trackingEnabled;
  document.getElementById('snarkLevel').value = settings.snarkLevel;
  document.getElementById('snarkValue').textContent = settings.snarkLevel;
}

function setupEventListeners() {
  // Snark level slider
  document.getElementById('snarkLevel').addEventListener('input', (e) => {
    document.getElementById('snarkValue').textContent = e.target.value;
  });

  // Save button
  document.getElementById('saveBtn').addEventListener('click', saveSettings);

  // Export data
  document.getElementById('exportData').addEventListener('click', exportData);

  // Clear data
  document.getElementById('clearData').addEventListener('click', clearData);

  // Test voice buttons
  document.getElementById('testElevenLabs').addEventListener('click', testElevenLabs);
  document.getElementById('testWebSpeech').addEventListener('click', testWebSpeech);
}

async function saveSettings() {
  const settings = {
    geminiApiKey: document.getElementById('geminiKey').value,
    elevenLabsApiKey: document.getElementById('elevenLabsKey').value,
    preferElevenLabs: document.getElementById('preferElevenLabs').checked,
    ghostEnabled: document.getElementById('ghostEnabled').checked,
    enableVoice: document.getElementById('enableVoice').checked,
    enableNotifications: document.getElementById('enableNotifications').checked,
    enablePageModifications: document.getElementById('enablePageModifications').checked,
    trackingEnabled: document.getElementById('trackingEnabled').checked,
    snarkLevel: parseInt(document.getElementById('snarkLevel').value)
  };

  await sendMessage({ type: 'SAVE_SETTINGS', settings });
  
  const status = document.getElementById('saveStatus');
  status.textContent = '✓ Settings saved!';
  setTimeout(() => { status.textContent = ''; }, 3000);
}

async function exportData() {
  const [tasks, tracking, settings] = await Promise.all([
    chrome.storage.local.get('muriel_tasks'),
    chrome.storage.local.get('muriel_tracking'),
    chrome.storage.local.get('muriel_settings')
  ]);

  const exportData = {
    exportDate: new Date().toISOString(),
    tasks: tasks.muriel_tasks || [],
    tracking: tracking.muriel_tracking || {},
    settings: settings.muriel_settings || {}
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = `muriel-export-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  
  URL.revokeObjectURL(url);
}

async function clearData() {
  if (!confirm('Are you sure you want to clear all Muriel data? This cannot be undone.')) {
    return;
  }

  await chrome.storage.local.clear();
  alert('All data cleared. Muriel will start fresh!');
  location.reload();
}

function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, resolve);
  });
}


async function testElevenLabs() {
  const apiKey = document.getElementById('elevenLabsKey').value;
  const status = document.getElementById('testStatus');
  
  if (!apiKey) {
    status.textContent = '❌ Please enter an ElevenLabs API key first';
    status.style.color = '#c62828';
    return;
  }

  status.textContent = '⏳ Testing ElevenLabs...';
  status.style.color = '#666';

  try {
    const voiceId = 'EXAVITQu4vr4xnSDxMaL'; // Default voice (Sarah)
    const testText = "Hello! I'm Muriel, your productivity ghost. Boo!";

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': apiKey
        },
        body: JSON.stringify({
          text: testText,
          model_id: 'eleven_monolingual_v1',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75
          }
        })
      }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail?.message || `API error: ${response.status}`);
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);
    
    audio.onended = () => {
      URL.revokeObjectURL(audioUrl);
      status.textContent = '✅ ElevenLabs working!';
      status.style.color = '#2e7d32';
    };
    
    audio.onerror = () => {
      status.textContent = '❌ Failed to play audio';
      status.style.color = '#c62828';
    };

    await audio.play();
    status.textContent = '🔊 Playing...';
    status.style.color = '#1565c0';

  } catch (e) {
    console.error('ElevenLabs test failed:', e);
    status.textContent = `❌ ${e.message}`;
    status.style.color = '#c62828';
  }
}

function testWebSpeech() {
  const status = document.getElementById('testStatus');

  if (!('speechSynthesis' in window)) {
    status.textContent = '❌ Web Speech not supported in this browser';
    status.style.color = '#c62828';
    return;
  }

  status.textContent = '🔊 Playing...';
  status.style.color = '#1565c0';

  const utterance = new SpeechSynthesisUtterance("Hello! I'm Muriel, your productivity ghost. Boo!");
  utterance.rate = 1.0;
  utterance.pitch = 1.1;

  utterance.onend = () => {
    status.textContent = '✅ Web Speech working!';
    status.style.color = '#2e7d32';
  };

  utterance.onerror = (e) => {
    status.textContent = `❌ Error: ${e.error}`;
    status.style.color = '#c62828';
  };

  speechSynthesis.speak(utterance);
}
