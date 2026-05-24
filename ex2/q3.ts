import { is } from 'ramda';
import { CExp, Exp, isAppExp, isBoolExp, isDefineExp, isIfExp, isNumExp, isPrimOp, isProcExp, isProgram, isVarRef, Program } from './L3/L3-ast';
import { Result, makeFailure, makeOk} from './shared/result';

/*
Purpose: Transform L2 AST to Python program string
Signature: l2ToPython(l2AST)
Type: [Parsed | Error] => Result<string>
*/
export const l2ToPython = (exp: Exp | Program): Result<string>  => {
    return makeOk(expToString(exp));
}

// helper functions
const isBinaryOp = (op: string): boolean => 
    ["+", "-", "*", "/", "<", ">", "=", "eq?", "and", "or"].includes(op);

const isUnaryOp = (op: string): boolean => 
    ["not", "number?", "boolean?", "symbol?", "string?"].includes(op);

const convertOp = (op: string): string => 
    op === "=" ? "==" :
    op === "eq?" ? "==" :
    op;

const expToString = (exp: Exp | CExp | Program): string => {
    if (isProgram(exp)) { return exp.exps.map(expToString).join("\n"); }
    if (isDefineExp(exp)) { return `${exp.var.var} = ${expToString(exp.val)}`; }
    if (isProcExp(exp)) { return `(lambda ` + exp.args.map(arg => arg.var).join(",") + ` : ` + exp.body.map(expToString).join(" ")+`)`; }
    
    if (isIfExp(exp)) { 
        return `(${expToString(exp.then)} if ${expToString(exp.test)} else ${expToString(exp.alt)})`; 
    }
    
    if (isPrimOp(exp)) { return exp.op; }
    if (isVarRef(exp)) { return exp.var; }
    if (isNumExp(exp)) { return exp.val.toString(); }
    if (isBoolExp(exp)) { return exp.val ? "True" : "False"; }    
    
    if (isAppExp(exp)) { 
        // act according to operator
        if(isPrimOp(exp.rator)) {
            if(isBinaryOp(exp.rator.op)) {
                const op = convertOp(exp.rator.op);
                const args = exp.rands.map(expToString).join(` ${op} `);
                return `(${args})`;
            }
            else if(isUnaryOp(exp.rator.op)) {
                const arg = expToString(exp.rands[0]);
                return `(${exp.rator.op} ${arg})`;         
            }
        }

        // default case - function application
        const appName = expToString(exp.rator);
        const appArgs = exp.rands.map(expToString).join(",");
        return `${appName}(${appArgs})`;
    }
        
    // shouldnt reach this point
    return 'op not supported';
};