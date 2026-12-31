import importlib.util
import json
import unittest
from pathlib import Path
from unittest.mock import Mock

spec=importlib.util.spec_from_file_location("runner",Path(__file__).parents[1]/"evaluate_llm.py")
runner=importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)

class Tests(unittest.TestCase):
    def test_api_contract(self):
        returned={"status":"completed","model":"test-model-snapshot","usage":{"input_tokens":27,"output_tokens":19,"total_tokens":46},"output":[{"type":"message","content":[{"type":"output_text","text":json.dumps({"candidates":[{"claim":"Example","paragraph":"P1","quote":"Before export"}]})}]}]}
        response=Mock()
        response.__enter__=Mock(return_value=response)
        response.__exit__=Mock(return_value=False)
        response.read.return_value=json.dumps(returned).encode()
        opener=Mock(return_value=response)
        out=runner.run("test-model","not-a-real-key",opener)
        req=opener.call_args.args[0]
        body=json.loads(req.data)
        self.assertEqual(req.full_url,runner.ENDPOINT)
        self.assertFalse(body["store"])
        self.assertTrue(body["text"]["format"]["strict"])
        self.assertNotIn("gold",json.loads(body["input"][1]["content"])[0])
        self.assertEqual(out["version"],"test-model-snapshot")
        self.assertEqual(out["usage"]["total_tokens"],46)
        self.assertEqual(len(out["prompt_sha256"]),64)
        self.assertNotIn("not-a-real-key",json.dumps(out))
    def test_incomplete(self):
        with self.assertRaises(ValueError):
            runner.parse_response({"status":"incomplete"},"m",{},"sha",10)
    def test_refusal(self):
        with self.assertRaises(ValueError):
            runner.parse_response({"status":"completed","model":"m","output":[{"type":"message","content":[{"type":"refusal"}]}]},"m",{},"sha",10)
if __name__=="__main__":
    unittest.main()
