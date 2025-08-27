
"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Fingerprint,
  Globe,
  Hand,
  Laptop,
  Smartphone,
  Sparkles,
  Tablet,
  User,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { scoreTransactionFraud } from "@/ai/flows/score-transaction-fraud";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { Transaction } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from 'date-fns';
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";

interface TransactionDetailProps {
  transaction: Transaction;
  updateTransaction: (
    updatedTransaction: Partial<Transaction> & { id: string }
  ) => void;
}

export function TransactionDetail({
  transaction,
  updateTransaction,
}: TransactionDetailProps) {
  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const [isClient, setIsClient] = React.useState(false);
  const { toast } = useToast();

  React.useEffect(() => {
    setIsClient(true);
  }, []);

  const handleAnalyzeTransaction = async () => {
    setIsAnalyzing(true);
    try {
      const transactionInput = { ...transaction };
      // Remove fields that the model doesn't need and shouldn't see
      delete transactionInput.isScored;
      delete transactionInput.isFraud;
      delete transactionInput.fraudScore;
      delete transactionInput.explanation;

      const scoreResult = await scoreTransactionFraud({
        transactionData: JSON.stringify(transactionInput),
      });

      updateTransaction({
        id: transaction.id,
        fraudScore: scoreResult.risk_score,
        explanation: scoreResult.explanation,
        isScored: true,
      });

    } catch (error) {
      console.error("Error analyzing transaction:", error);
      toast({
        title: "Analysis Error",
        description: "Could not complete the fraud analysis. Please try again.",
        variant: "destructive",
      });
      updateTransaction({ id: transaction.id, isScored: false, fraudScore: undefined, explanation: undefined });
    } finally {
      setIsAnalyzing(false);
    }
  };


  const fraudScore = transaction.fraudScore ?? 0;
  const scorePercentage = Math.round(fraudScore * 100);

  let progressColor = "bg-green-500";
  let scoreText = "Low Risk";
  let ScoreIcon = ShieldCheck;
  if (scorePercentage > 75) {
    progressColor = "bg-destructive";
    scoreText = "High Risk";
    ScoreIcon = ShieldAlert;
  } else if (scorePercentage > 40) {
    progressColor = "bg-yellow-500";
    scoreText = "Medium Risk";
    ScoreIcon = ShieldAlert;
  }

  const getDeviceIcon = () => {
    switch (transaction.device) {
      case "Mobile":
        return <Smartphone className="h-4 w-4 text-muted-foreground" />;
      case "Desktop":
        return <Laptop className="h-4 w-4 text-muted-foreground" />;
      case "Tablet":
        return <Tablet className="h-4 w-4 text-muted-foreground" />;
      default:
        return <Laptop className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const handlePlaceHold = () => {
    updateTransaction({ id: transaction.id, status: 'ON_HOLD' });
    toast({
      title: "Transaction Held",
      description: `Transaction ${transaction.id} has been placed on hold.`,
    });
  };

  const handleApprove = () => {
    updateTransaction({ id: transaction.id, status: 'COMPLETED' });
    toast({
      title: "Transaction Approved",
      description: `Transaction ${transaction.id} has been approved.`,
    });
  };
  
  const handleDismiss = () => {
    toast({
      title: "Alert Dismissed",
      description: `The alert for transaction ${transaction.id} has been dismissed.`,
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-6">
        {transaction.isFraud && (
          <Alert variant="destructive">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>Confirmed Fraudulent Transaction</AlertTitle>
            <AlertDescription>
              This transaction is part of the ground truth dataset and is known to be fraudulent.
            </AlertDescription>
          </Alert>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Fraud Analysis</CardTitle>
            <CardDescription>
              AI-powered fraud score and explanation for this transaction.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!transaction.isScored ? (
                <div className="flex flex-col items-center justify-center text-center p-8 border-2 border-dashed rounded-lg">
                    <p className="text-muted-foreground mb-4">This transaction has not been analyzed.</p>
                    <Button onClick={handleAnalyzeTransaction} disabled={isAnalyzing}>
                      <Sparkles className="mr-2 h-4 w-4" />
                      {isAnalyzing ? 'Analyzing...' : 'Analyze Transaction'}
                    </Button>
                </div>
            ) : (
              isAnalyzing ? (
                <div className="space-y-4">
                  <Skeleton className="h-8 w-1/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : (
                <div className="space-y-4">
                    <div className="flex items-center gap-2">
                        <ScoreIcon className={`h-6 w-6 ${scorePercentage > 75 ? 'text-destructive' : scorePercentage > 40 ? 'text-yellow-500' : 'text-green-500'}`}/>
                        <h3 className="text-2xl font-bold">{scoreText}</h3>
                        <Badge variant={scorePercentage > 75 ? "destructive" : scorePercentage > 40 ? "default" : "secondary"}>
                            Score: {scorePercentage}
                        </Badge>
                    </div>
                    <Progress value={scorePercentage} indicatorClassName={progressColor} />
                    
                    {transaction.explanation && (
                        <p className="text-sm text-muted-foreground bg-secondary p-4 rounded-lg border mt-4">
                        {transaction.explanation}
                        </p>
                    )}
                    <div className="flex gap-2 pt-4">
                        <Button onClick={handlePlaceHold}><Hand className="mr-2 h-4 w-4"/> Place Hold</Button>
                        <Button onClick={handleApprove} variant="secondary"><CheckCircle2 className="mr-2 h-4 w-4"/> Approve</Button>
                        <Button onClick={handleDismiss} variant="ghost">Dismiss Alert</Button>
                    </div>
                </div>
              )
            )}
          </CardContent>
        </Card>
        <Card>
            <CardHeader>
                <CardTitle>Transaction Path</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <User className="h-8 w-8 text-muted-foreground"/>
                        <div>
                            <p className="font-semibold">{transaction.sender.name}</p>
                            <p className="text-sm text-muted-foreground">{transaction.sender.accountNumber}</p>
                        </div>
                    </div>
                    <div className="flex flex-col items-center">
                        <p className="font-bold text-lg text-primary">${transaction.amount.toFixed(2)}</p>
                        <ChevronRight className="h-8 w-8 text-muted-foreground"/>
                    </div>
                     <div className="flex items-center gap-3 text-right">
                        <div>
                            <p className="font-semibold">{transaction.recipient.name}</p>
                            <p className="text-sm text-muted-foreground">{transaction.recipient.accountNumber}</p>
                        </div>
                        <User className="h-8 w-8 text-muted-foreground"/>
                    </div>
                </div>
            </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-1">
        <Card>
          <CardHeader>
            <CardTitle>Metadata</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><Fingerprint /> Transaction ID</span>
              <span className="font-mono text-xs">{transaction.id}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><Clock/> Timestamp</span>
              <span>{isClient ? format(parseISO(transaction.timestamp), "MMM d, yyyy 'at' h:mm a") : '...'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><AlertCircle /> Status</span>
              <Badge variant={transaction.status === 'FLAGGED' || transaction.status === 'ON_HOLD' ? 'destructive' : 'secondary'}>{transaction.status}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><Globe /> Location</span>
              <span>{transaction.location}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2">IP Address</span>
              <span className="font-mono">{transaction.ipAddress}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2">
                {getDeviceIcon()}
                Device
                </span>
              <span>{transaction.device}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
