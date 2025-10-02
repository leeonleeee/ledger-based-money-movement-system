#!/usr/bin/env node

/**
 * Simple OpenAPI validation script
 * Validates the openapi.yaml file and checks basic structure
 */

const fs = require('fs');
const yaml = require('js-yaml');

function validateOpenAPI() {
  try {
    console.log('🔍 Validating OpenAPI specification...');
    
    // Load and parse YAML
    const content = fs.readFileSync('openapi.yaml', 'utf8');
    const spec = yaml.load(content);
    
    // Basic structure validation
    const requiredFields = ['openapi', 'info', 'paths', 'components'];
    const missingFields = requiredFields.filter(field => !spec[field]);
    
    if (missingFields.length > 0) {
      throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
    }
    
    // Check OpenAPI version
    if (!spec.openapi.startsWith('3.0')) {
      throw new Error(`Unsupported OpenAPI version: ${spec.openapi}`);
    }
    
    // Count endpoints
    const pathCount = Object.keys(spec.paths).length;
    const operationCount = Object.values(spec.paths)
      .reduce((total, path) => total + Object.keys(path).length, 0);
    
    // Count schemas
    const schemaCount = Object.keys(spec.components.schemas || {}).length;
    const responseCount = Object.keys(spec.components.responses || {}).length;
    
    console.log('✅ OpenAPI specification is valid!');
    console.log(`📊 Statistics:`);
    console.log(`   - API Version: ${spec.info.version}`);
    console.log(`   - OpenAPI Version: ${spec.openapi}`);
    console.log(`   - Endpoints: ${pathCount}`);
    console.log(`   - Operations: ${operationCount}`);
    console.log(`   - Schemas: ${schemaCount}`);
    console.log(`   - Response Templates: ${responseCount}`);
    console.log(`   - Tags: ${spec.tags?.length || 0}`);
    
    // List all endpoints
    console.log(`\n📋 Available Endpoints:`);
    Object.entries(spec.paths).forEach(([path, methods]) => {
      Object.keys(methods).forEach(method => {
        const operation = methods[method];
        console.log(`   ${method.toUpperCase().padEnd(6)} ${path.padEnd(35)} - ${operation.summary}`);
      });
    });
    
    console.log(`\n🎯 Ready for testing with Swagger VSCode extension!`);
    console.log(`   1. Install "Swagger Viewer" extension in VSCode`);
    console.log(`   2. Open openapi.yaml in VSCode`);
    console.log(`   3. Right-click and select "Preview Swagger"`);
    console.log(`   4. Start the server: npm run dev`);
    console.log(`   5. Test the APIs interactively!`);
    
  } catch (error) {
    console.error('❌ Validation failed:', error.message);
    process.exit(1);
  }
}

// Run validation
validateOpenAPI();
