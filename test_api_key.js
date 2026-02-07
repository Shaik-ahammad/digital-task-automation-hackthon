/**
 * Gemini API Key Tester
 * Tests your API key with different models to find which ones work.
 * Run with: node test_api_key.js
 */

require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

const API_KEY = process.env.GEMINI_API_KEY;

console.log('🔑 Gemini API Key Tester');
console.log('='.repeat(50));

if (!API_KEY) {
    console.log('❌ No GEMINI_API_KEY found!');
    console.log('   Create a .env file with: GEMINI_API_KEY=your_key_here');
    process.exit(1);
}

console.log(`\n🔑 API Key: ${API_KEY.substring(0, 10)}...${API_KEY.substring(API_KEY.length - 4)} (length: ${API_KEY.length})`);

const genAI = new GoogleGenerativeAI(API_KEY);

// Models to test
const MODELS_TO_TEST = [
    'gemini-1.5-flash',
    'gemini-1.5-pro',
    'gemini-pro',
    'gemini-1.0-pro',
];

async function testModel(modelName) {
    try {
        console.log(`\n📍 Testing: ${modelName}`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent('Say exactly: "Hello, I am working!"');
        const text = result.response.text().trim();
        console.log(`   ✅ SUCCESS - Response: ${text.substring(0, 50)}...`);
        return { model: modelName, success: true };
    } catch (error) {
        const errMsg = error.message || String(error);
        if (errMsg.includes('API_KEY_INVALID')) {
            console.log(`   ❌ FAILED - Invalid API Key`);
        } else if (errMsg.includes('not found')) {
            console.log(`   ❌ FAILED - Model not available`);
        } else if (errMsg.includes('quota') || errMsg.includes('429')) {
            console.log(`   ⚠️  QUOTA - Rate limited, but key seems valid`);
            return { model: modelName, success: true, rateLimit: true };
        } else {
            console.log(`   ❌ FAILED - ${errMsg.substring(0, 80)}`);
        }
        return { model: modelName, success: false, error: errMsg };
    }
}

async function main() {
    console.log('\n🧪 Testing models...');
    console.log('='.repeat(50));

    const results = [];
    for (const model of MODELS_TO_TEST) {
        const result = await testModel(model);
        results.push(result);
    }

    console.log('\n' + '='.repeat(50));
    console.log('\n📊 RESULTS:');

    const working = results.filter(r => r.success);
    if (working.length > 0) {
        console.log(`✅ Working models: ${working.map(r => r.model).join(', ')}`);
        console.log(`\n💡 Recommended: Use '${working[0].model}' in your application`);

        // Update .env with working model
        const fs = require('fs');
        const envPath = '.env';
        let envContent = fs.readFileSync(envPath, 'utf8');
        if (!envContent.includes('GEMINI_MODEL=')) {
            envContent += `\nGEMINI_MODEL=${working[0].model}\n`;
            fs.writeFileSync(envPath, envContent);
            console.log(`   Updated .env with GEMINI_MODEL=${working[0].model}`);
        }
    } else {
        console.log('❌ No working models found!');
        console.log('   Please check:');
        console.log('   1. Your API key is valid (get from https://makersuite.google.com/app/apikey)');
        console.log('   2. You have the Generative Language API enabled');
        console.log('   3. Try creating a new API key');
    }
}

main().catch(console.error);
