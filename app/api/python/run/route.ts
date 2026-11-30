import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { script, args } = body;

    const allowedScripts = ['crawler.py', 'audit_engine.py', 'schema_generator.py', 'html_fixer.py', 'cli.py'];
    const scriptName = script || 'cli.py';

    if (!allowedScripts.includes(scriptName)) {
      return NextResponse.json({ success: false, error: 'Unauthorized script' }, { status: 400 });
    }

    const scriptPath = path.join(process.cwd(), scriptName);
    const scriptArgs = Array.isArray(args) ? args : ['--pages', '5'];

    return new Promise<NextResponse>((resolve) => {
      const pyProcess = spawn('python3', [scriptPath, ...scriptArgs]);
      let stdout = '';
      let stderr = '';

      pyProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      pyProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      pyProcess.on('close', (code) => {
        resolve(
          NextResponse.json({
            success: code === 0,
            exitCode: code,
            script: scriptName,
            stdout,
            stderr
          })
        );
      });

      // 25 second timeout safeguard
      setTimeout(() => {
        pyProcess.kill();
        resolve(
          NextResponse.json({
            success: false,
            error: 'Python script execution timed out after 25s',
            stdout,
            stderr
          })
        );
      }, 25000);
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
