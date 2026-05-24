import { ClassExp, ProcExp, Exp, Program, makeProcExp, CExp, Binding, makeIfExp, VarDecl, makePrimOp, makeAppExp, makeVarRef, makeLitExp, makeDefineExp, isProgram, isDefineExp, isProcExp, isClassExp, isAppExp, isIfExp, makeVarDecl, isAtomicExp, isLetExp, isLitExp, makeLetExp, makeBinding, isCExp, makeProgram } from "./L3-ast";
import { Result, bind, isOk, makeFailure, makeOk, mapResult } from "../shared/result";
import { makeSymbolSExp } from "./L3-value";
import { evalL3program } from "./L3-eval-env";

/*
Purpose: Transform ClassExp to ProcExp
Signature: class2proc(classExp)
Type: ClassExp => ProcExp
*/
export const class2proc = (exp: ClassExp): ProcExp => {
    // we transform class expressions to proc expressions
/* example:    
    (define pair
        (class (a b)
            ((first (lambda () a))
             (second (lambda () b))
             (sum (lambda () (+ a b)))
             (scale (lambda (k) (pair (* k a) (* k b))))
            )
        )
    )
    
    turns into:

    (define pair
        (lambda (a b)                          
            (lambda (msg)                       
                (if (eq? msg 'first)
                    (lambda () a)
                (if (eq? msg 'second)
                    (lambda () b)
                (if (eq? msg 'sum)
                    (lambda () (+ a b))
                (if (eq? msg 'scale)
                    (lambda (k) (pair (* k a) (* k b)))
                'error)))))))
    )
*/


    const procArgs = exp.fields;

    // unpack fields and method name into one expression
    let procBody: CExp = makeLitExp(makeSymbolSExp("error")); // default case is - "error"
    
    // unpack methods into nested if expressions
    for(let i = exp.methods.length - 1; i >= 0; i--) {
        const method = exp.methods[i];
        
        // Extract method body if it's a lambda with no args
        let methodBody: CExp = method.val;
        if(isProcExp(method.val) && method.val.args.length === 0 && method.val.body.length === 1) {
            methodBody = method.val.body[0];
        }

        // we create a test condition for the method name
        const testCondition = makeAppExp(
            makePrimOp("eq?"), // use the "eq?" primitive operation
            [
                makeVarRef("msg"), // reference the method name variable
                makeLitExp(makeSymbolSExp(method.var.var))
            ]
        );
        // we build the if expression for the method and keep nesting it
        procBody = makeIfExp(testCondition, methodBody, procBody);
    }

    const lambda = makeProcExp([makeVarDecl("msg")], [procBody]);

    // lambda (vars method, methods lambda)
    return makeProcExp(procArgs, [lambda]);
}

/*
Purpose: Transform all class forms in the given AST to procs
Signature: transform(AST)
Type: [Exp | Program] => Result<Exp | Program>
*/

// export type Exp = DefineExp | CExp;
// export type AtomicExp = NumExp | BoolExp | StrExp | PrimOp | VarRef;
// export type CompoundExp = AppExp | IfExp | ProcExp | LetExp | LitExp | ClassExp;
// export type CExp =  AtomicExp | CompoundExp;

export const transform = (exp: Exp | Program): Result<Exp | Program> => {
    // based on the type of the expression, we will transform it accordingly
    if(isProgram(exp)) {
        const transformedExps = exp.exps.map(e => transform(e));
        if(transformedExps.every(isOk)) {
            return makeOk(
                makeProgram(transformedExps.map(r => r.value as Exp)
            ));
        } else {
            return makeFailure(`Failed to transform Program`);
        }
    }
    
    if(isDefineExp(exp)) {
        const transformedVal = transform(exp.val);
        if(isOk(transformedVal)) {
            return makeOk(makeDefineExp(exp.var, transformedVal.value as CExp));
        } else {
            return makeFailure(`Failed to transform DefineExp: ${exp}`);
        }
    }
    
    if(isAtomicExp(exp)) { return makeOk(exp); } // atomic expressions are basic expressions, we return them as is
    
    if(isCExp(exp)) {
        if(isAppExp(exp)) {
            const funcName = transform(exp.rator);
            const args = mapResult(transform, exp.rands);
            if(isOk(funcName) && isOk(args))
                return makeOk(makeAppExp(funcName.value as CExp, args.value as CExp[]));
            else
                return makeFailure(`Failed to transform AppExp: ${exp}`);
        }
        
        if(isIfExp(exp)) { 
            const test = transform(exp.test);
            const then = transform(exp.then);
            const alt = transform(exp.alt);
            if(isOk(test) && isOk(then) && isOk(alt))
                return makeOk(makeIfExp(test.value as CExp, then.value as CExp, alt.value as CExp));
            else 
                return makeFailure(`Failed to transform IfExp: ${exp}`);
        }
        
        if(isProcExp(exp)) {
            // transform each expression in the body of the proc expression
            const transformedBody = exp.body.map(e => transform(e));

            // if all succeeded, return transformed lambda
            if(transformedBody.every(isOk)) {
                // extract the value from each Result obj
                const body = transformedBody.map(r => r.value as CExp);
                return makeOk(makeProcExp(exp.args, body));
            } else {
                return makeFailure(`Failed to transform ProcExp body`);
            }
        }
        
        if(isLetExp(exp)){
            const transformedBindings: Binding[] = [];
            // first we make the new bindings
            for(let i = 0; i < exp.bindings.length; i++) {
                const transformedVal = transform(exp.bindings[i].val);
                if(isOk(transformedVal)) {
                    const transformedBinding = makeBinding(
                                exp.bindings[i].var.var,
                                transformedVal.value as CExp
                            );
                    transformedBindings.push(transformedBinding);
                }
                else {
                    return makeFailure(`Failed to transform LetExp body`);
                }
            }

            // then we transform the body of the let expression
            const transformedBody = exp.body.map(e => transform(e));
            
            if(transformedBody.every(isOk)) {
                return makeOk(makeLetExp(
                    transformedBindings, 
                    transformedBody.map(r => r.value as CExp)));
            }
            else {
                return makeFailure(`Failed to transform LetExp body`);
            }
        }
        
        // literal expressions are basic expressions, we return them as is
        if(isLitExp(exp)){ return makeOk(exp); }

        // we use the class2proc function to transform class expressions to proc expressions recursively
        if(isClassExp(exp)) { return transform(class2proc(exp)); }
    }


    // shouldnt reach this point
    return makeFailure(`Expression type not supported for transformation: ${exp}`);
    
};
